import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ImageBackground,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import type { AppScreenProps } from '../../types';
import { useFetch, usePaginatedFetch } from '../../hooks';
import { shareCsvInApp } from '../../utils/documents';
import {
  DateRangeSheet,
  DayRange,
  formatDay,
} from '../../components/DateRangeSheet';
import {
  BUSINESS,
  BusinessRow,
  businessDetailRoute,
  extractBusinessPage,
  fetchMetrics,
  filterRowsByDashboardPeriod,
  getDashboardFilterRange,
} from './businessLists';

const gridBg = require('../../assets/images/grid-bg.png');
const icChevron = require('../../assets/images/ic-chevron.png');
const icDownload = require('../../assets/images/ic-download.png');

const LOAD_MORE_THRESHOLD = 320;

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const endOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};

/**
 * Dashboard "View More" (web /admin/dashboard/{organisation,broker,individual}-
 * business and /organization/dashboard/{broker,individual}-business): the full
 * list with a from–to date filter, the Business revenue pill and CSV export.
 * Opened from the dashboard with its preset (All Time / This Month / This
 * Week), whose range seeds the date filter like the web's
 * getDashboardFilterRange.
 */
export const BusinessListScreen = ({
  navigation,
  route,
}: AppScreenProps<'BusinessList'>) => {
  const insets = useSafeAreaInsets();
  const { kind } = route.params;
  const filter = route.params.filter ?? 'all_time';
  const cfg = BUSINESS[kind];

  // Range seeded from the dashboard preset; `seeded` stays true until the
  // user picks their own dates (web: hideLoadMore while opened from the
  // dashboard → every page loaded and rows filtered to the period).
  const seed = useMemo(() => getDashboardFilterRange(filter), [filter]);
  const [range, setRange] = useState<DayRange | null>(seed);
  const [seeded, setSeeded] = useState(!!seed);
  const [sheetOpen, setSheetOpen] = useState(false);

  const fromDatetime = range ? startOfDay(range.from).toISOString() : undefined;
  const toDatetime = range ? endOfDay(range.to).toISOString() : undefined;

  const { items, loading, loadingMore, hasMore, error, loadMore, reload } =
    usePaginatedFetch(
      token => cfg.list({ filter, nextToken: token, fromDatetime, toDatetime }),
      extractBusinessPage,
      [kind, filter, fromDatetime, toDatetime],
    );

  useEffect(() => {
    if (seeded && hasMore && !loading && !loadingMore) {
      loadMore();
    }
  }, [seeded, hasMore, loading, loadingMore, loadMore]);

  const rows = useMemo(
    () => (seeded ? filterRowsByDashboardPeriod(items, filter) : items),
    [seeded, items, filter],
  );

  const metricsFetcher = useCallback(
    () => fetchMetrics(cfg.scope, filter),
    [cfg.scope, filter],
  );
  const { data: rawMetrics, loading: metricsLoading } = useFetch<any>(
    metricsFetcher,
    [cfg.scope, filter],
  );
  const metrics = rawMetrics?.data ?? rawMetrics ?? {};
  const revenue = cfg.revenueKey ? metrics?.[cfg.revenueKey] : undefined;

  const onExport = () => {
    if (!rows.length) {
      Alert.alert('Nothing to export', 'There are no rows to download.');
      return;
    }
    shareCsvInApp(
      `${kind}-business.csv`,
      cfg.csvHeaders,
      rows.map((r: any, i: number) => cfg.csvRow(r, i)),
    ).catch(() => Alert.alert('Export failed', 'Could not generate the CSV.'));
  };

  const openRow = (item: any) => {
    const target = businessDetailRoute(kind, item);
    if (target) {
      (navigation.navigate as any)(target.name, target.params);
    }
  };

  const rangeLabel = range
    ? `${formatDay(range.from)} – ${formatDay(range.to)}`
    : 'All dates';

  // The calendar only allows past days; clamp a seeded month/week end.
  const sheetInitial = range
    ? {
        from: range.from,
        to: range.to > new Date() ? new Date() : range.to,
      }
    : null;

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={e => {
          const { layoutMeasurement, contentOffset, contentSize } =
            e.nativeEvent;
          if (
            contentSize.height - contentOffset.y - layoutMeasurement.height <
            LOAD_MORE_THRESHOLD
          ) {
            loadMore();
          }
        }}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + scaleWidth(10) },
          { paddingBottom: insets.bottom + scaleWidth(60) },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            activeOpacity={0.8}
            onPress={() => navigation.goBack()}
          >
            <Image source={icChevron} style={styles.backIcon} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{cfg.title}</Text>
          <View style={styles.backBtnPlaceholder} />
        </View>

        {/* Business pill + CSV */}
        <View style={styles.topRow}>
          {cfg.revenueKey ? (
            <View style={styles.bizWrap}>
              <Text style={styles.bizLabel}>Business</Text>
              <View style={styles.bizPill}>
                {metricsLoading && rawMetrics == null ? (
                  <ActivityIndicator size="small" color={appColors.maroon} />
                ) : (
                  <Text style={styles.bizValue}>${revenue ?? '--'}</Text>
                )}
              </View>
            </View>
          ) : (
            <View />
          )}
          <TouchableOpacity
            style={styles.exportBtn}
            activeOpacity={0.85}
            onPress={onExport}
          >
            <Image source={icDownload} style={styles.exportIcon} />
            <Text style={styles.exportText}>Download CSV</Text>
          </TouchableOpacity>
        </View>

        {/* Date filter */}
        <View style={styles.dateRow}>
          <TouchableOpacity
            style={[styles.dateChip, range && styles.dateChipOn]}
            activeOpacity={0.85}
            onPress={() => setSheetOpen(true)}
          >
            <Text
              style={[styles.dateText, range && styles.dateTextOn]}
              numberOfLines={1}
            >
              {rangeLabel}
            </Text>
          </TouchableOpacity>
          {range ? (
            <TouchableOpacity
              style={styles.clearChip}
              activeOpacity={0.85}
              onPress={() => {
                setSeeded(false);
                setRange(null);
              }}
            >
              <Text style={styles.clearText}>Clear</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* List */}
        {loading && items.length === 0 ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(30) }}
          />
        ) : error && items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              activeOpacity={0.85}
              onPress={reload}
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No Records found.</Text>
          </View>
        ) : (
          <View style={styles.card}>
            {rows.map((item: any, i: number) => (
              <View key={String(item?.id ?? i)}>
                {i > 0 ? <View style={styles.divider} /> : null}
                <BusinessRow
                  kind={kind}
                  item={item}
                  index={i}
                  onPress={
                    businessDetailRoute(kind, item)
                      ? () => openRow(item)
                      : undefined
                  }
                />
              </View>
            ))}
          </View>
        )}
        {loadingMore ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(16) }}
          />
        ) : null}
      </ScrollView>

      <DateRangeSheet
        visible={sheetOpen}
        title="Filter by date"
        initial={sheetInitial}
        onClose={() => setSheetOpen(false)}
        onApply={r => {
          setSheetOpen(false);
          setSeeded(false);
          setRange(r);
        }}
      />
    </ImageBackground>
  );
};

const shadow = {
  shadowColor: '#3d2014',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: appColors.background },
  scroll: { paddingHorizontal: scaleWidth(20) },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(18),
  },
  backBtn: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  backBtnPlaceholder: { width: scaleWidth(44), height: scaleWidth(44) },
  backIcon: {
    width: scaleWidth(17),
    height: scaleWidth(17),
    tintColor: appColors.coffeeDark,
    transform: [{ scaleX: -1 }],
  },
  headerTitle: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },

  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(12),
  },
  bizWrap: { flexDirection: 'row', alignItems: 'center' },
  bizLabel: {
    ...typography(700, 16, 'coffeeDark'),
    fontWeight: '700',
    marginRight: scaleWidth(10),
  },
  bizPill: {
    minWidth: scaleWidth(70),
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(20),
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(7),
    ...shadow,
  },
  bizValue: { ...typography(700, 15, 'maroon'), fontWeight: '700' },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(8),
  },
  exportIcon: {
    width: scaleWidth(14),
    height: scaleWidth(14),
    tintColor: appColors.coffeeDark,
    marginRight: scaleWidth(6),
  },
  exportText: { ...typography(600, 12, 'coffeeDark'), fontWeight: '600' },

  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: scaleWidth(14),
  },
  dateChip: {
    flexShrink: 1,
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(9),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.white,
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
  },
  dateChipOn: {
    backgroundColor: appColors.maroon,
    borderColor: appColors.maroon,
  },
  dateText: { ...typography(600, 13, 'coffeeDark'), fontWeight: '600' },
  dateTextOn: { color: appColors.white },
  clearChip: {
    marginLeft: scaleWidth(8),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(9),
  },
  clearText: { ...typography(600, 13, 'maroonLink'), fontWeight: '600' },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    paddingHorizontal: scaleWidth(16),
    ...shadow,
  },
  divider: { height: 1, backgroundColor: '#F1EDEA' },
  empty: { alignItems: 'center', paddingVertical: scaleWidth(36) },
  emptyText: { ...typography('regular', 14, 'gray') },
  errorText: {
    ...typography(500, 14, 'error'),
    textAlign: 'center',
    marginBottom: scaleWidth(12),
  },
  retryBtn: {
    paddingHorizontal: scaleWidth(22),
    paddingVertical: scaleWidth(10),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.maroon,
  },
  retryText: { ...typography(600, 14, 'white'), fontWeight: '600' },
});
