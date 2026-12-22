import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ImageBackground,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { appColors, typography, scaleWidth } from '../../global';
import { AppStackParamList } from '../../types';
import { useAppSelector } from '../../store';
import {
  userProfileSelector,
  currentSearchSelector,
  userRoleSelector,
  isNYRegionSelector,
} from '../../slices';
import { RegionToggle } from '../../components/RegionToggle';
import { useNycHistory, NycHistoryRow } from '../../hooks/useNycHistory';
import { openNycReport } from '../../services/nycReports';
import { errorMessage } from '../../utils/notify';
import { usePaginatedFetch } from '../../hooks';
import { useInProgressRefresh } from '../../hooks/useInProgressRefresh';
import { searchStatusMeta } from '../../utils';
import { fetchPaHistoryPage, samePage } from '../../utils/searchHistory';
import { RangeFilter, DateRange } from '../../components/RangeFilter';
import { extractLatLng } from '../../api/geocode';
import { useDrawer } from '../../context/DrawerContext';
import { saveLocalFile } from '../../utils/documents';
import {
  fetchReportZip,
  fileErrorMessage,
  ReportNotReadyError,
} from '../../services/reportFiles';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icPin = require('../../assets/images/ic-pin.png');
const icSearch = require('../../assets/images/ic-search.png');
const icClock = require('../../assets/images/ic-clock.png');
const icEye = require('../../assets/images/ic-eye.png');
const icDownload = require('../../assets/images/ic-download.png');

type HistoryItem = {
  id: string;
  address: string;
  when: string;
  status: string;
  searchId?: string;
  downloadLink?: string;
  latitude?: number;
  longitude?: number;
};

const formatWhen = (raw?: string | number): string => {
  if (!raw) {
    return '';
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) {
    return String(raw);
  }
  return d.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const mapHistory = (items: any[]): HistoryItem[] => {
  return items.map((it, i) => {
    const coord = extractLatLng(it);
    return {
      id: String(it.id ?? it.search_id ?? i),
      address: it.address ?? it.searchAddress ?? '—',
      when: formatWhen(
        it.created_at ??
          it.createdAt ??
          it.property_summary?.['Date of Search'],
      ),
      status: String(it.status ?? 'SUCCESS'),
      searchId: it.search_id ?? it.searchId ?? it.id,
      downloadLink:
        it.downloadLink ?? it.download_link ?? it.zip_url ?? undefined,
      latitude: coord?.latitude,
      longitude: coord?.longitude,
    };
  });
};

// Used both as a Home-stack screen (reached via "View More", has a back button)
// and as a top-level tab (no back target). Uses the navigation hook so it works
// in either navigator.
export const SearchHistoryScreen = () => {
  const insets = useSafeAreaInsets();
  const rootNav = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { openDrawer } = useDrawer();
  const profile = useAppSelector(userProfileSelector);
  const liveSearch = useAppSelector(currentSearchSelector);
  const role = useAppSelector(userRoleSelector);
  const isAgent = role === 'agent';
  const isNY = useAppSelector(isNYRegionSelector);
  const nyc = useNycHistory();
  const brokerId = profile?.sub;
  const [query, setQuery] = useState('');
  const [range, setRange] = useState<DateRange>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Links found on tap for rows whose stored record had none (keyed by row id).
  const [resolvedLinks, setResolvedLinks] = useState<Record<string, string>>(
    {},
  );

  // Download the report ZIP (same as the web's history "Download" action):
  // signed URL → local file → iOS share sheet / Android Downloads, plus the
  // DOWNLOAD audit log. Rows without a stored link (search finished while the
  // app was closed) are resolved from the search status instead of staying
  // disabled; the history record is repaired at the same time.
  const onDownload = useCallback(
    async (item: HistoryItem) => {
      setDownloadingId(item.id);
      try {
        const { file, rawLink } = await fetchReportZip({
          rawLink: item.downloadLink ?? resolvedLinks[item.id],
          searchId: item.searchId,
          historyId: item.id,
          address: item.address,
        });
        if (!item.downloadLink) {
          setResolvedLinks(prev => ({ ...prev, [item.id]: rawLink }));
        }
        await saveLocalFile(file);
      } catch (e: any) {
        if (e instanceof ReportNotReadyError) {
          Alert.alert('Not ready', e.message);
        } else {
          Alert.alert(
            'Download failed',
            fileErrorMessage(e, 'Could not download the file.'),
          );
        }
      } finally {
        setDownloadingId(null);
      }
    },
    [resolvedLinks],
  );

  // Paginated (loads more as the user scrolls). Re-fetches page one when the
  // user/role changes or an in-flight search changes state (e.g. → SUCCESS).
  const {
    items: rawItems,
    loading,
    loadingMore,
    loadMore,
  } = usePaginatedFetch(
    // Agents: /get-agent-searches like the web; others /list-search-histories.
    token =>
      fetchPaHistoryPage(role, brokerId, {
        limit: 20,
        ...range, // server-side date filter (web DateFilter)
        nextToken: token,
      }),
    samePage, // NY rows hidden (same as web)
    [
      role,
      isAgent,
      brokerId,
      liveSearch.status,
      range.fromDatetime,
      range.toDatetime,
    ],
  );
  const mappedAll = useMemo(() => mapHistory(rawItems), [rawItems]);
  // Rows still IN_PROGRESS are re-checked and repaired, like the web table.
  const patches = useInProgressRefresh(mappedAll, liveSearch.searchId);
  const items = useMemo(() => {
    const mapped = mappedAll.map(it =>
      patches[it.id]
        ? {
            ...it,
            status: patches[it.id].status,
            downloadLink: it.downloadLink ?? patches[it.id].downloadLink,
          }
        : it,
    );
    if (!query.trim()) {
      return mapped;
    }
    const q = query.trim().toLowerCase();
    return mapped.filter(it => it.address.toLowerCase().includes(q));
  }, [mappedAll, patches, query]);

  // NY tab (web NySearchHistoryTable): refreshed whenever the tab is shown.
  const nycReload = nyc.reload;
  useFocusEffect(
    useCallback(() => {
      if (isNY) {
        nycReload();
      }
    }, [isNY, nycReload]),
  );
  const nyRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? nyc.rows.filter(r => r.address.toLowerCase().includes(q))
      : nyc.rows;
  }, [nyc.rows, query]);

  const onNyDownload = useCallback(async (row: NycHistoryRow) => {
    if (!row.downloadLink) {
      return;
    }
    setDownloadingId(row.id);
    try {
      await openNycReport(
        row.downloadLink,
        `NYC_Report_${row.lot?.bbl || row.id}`,
      );
    } catch (e) {
      Alert.alert(
        'Download failed',
        errorMessage(e, 'Could not download the file.'),
      );
    } finally {
      setDownloadingId(null);
    }
  }, []);

  const mapItems = isNY
    ? nyRows.map(r => ({
        id: r.id,
        address: r.address,
        when: r.when,
        status: r.status ?? 'SUCCESS',
        latitude: r.latitude,
        longitude: r.longitude,
        nyc: r.lot ?? undefined,
      }))
    : items;

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
        translucent={false}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={e => {
          const { layoutMeasurement, contentOffset, contentSize } =
            e.nativeEvent;
          const distanceToBottom =
            contentSize.height - contentOffset.y - layoutMeasurement.height;
          if (!isNY && distanceToBottom < 320) {
            loadMore();
          }
        }}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + scaleWidth(10) },
          { paddingBottom: insets.bottom + scaleWidth(110) },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.menuBtn}
            activeOpacity={0.8}
            onPress={openDrawer}
          >
            <Image source={icMenu} style={styles.menuIcon} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Search History</Text>
          <TouchableOpacity
            style={styles.filterBtn}
            activeOpacity={0.8}
            disabled={mapItems.length === 0}
            onPress={() => rootNav.navigate('SearchMap', { items: mapItems })}
          >
            <Image source={icPin} style={styles.filterIcon} />
          </TouchableOpacity>
        </View>

        {/* Search */}
        <View style={styles.searchBox}>
          <Image source={icSearch} style={styles.searchIcon} />
          <TextInput
            style={styles.searchText}
            value={query}
            onChangeText={setQuery}
            placeholder="Search address..."
            placeholderTextColor={appColors.gray}
          />
        </View>

        {/* Pennsylvania / New York tabs (web history tabs, default = region) */}
        <View style={styles.rangeWrap}>
          <RegionToggle />
        </View>

        {/* Date filter (server-side, like the web's history DateFilter) */}
        {!isNY ? (
          <View style={styles.rangeWrap}>
            <RangeFilter onChange={setRange} />
          </View>
        ) : null}

        {/* History cards */}
        {isNY ? (
          nyc.loading && nyc.rows.length === 0 ? (
            <ActivityIndicator
              color={appColors.maroon}
              style={{ marginTop: scaleWidth(40) }}
            />
          ) : nyc.error && nyc.rows.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{nyc.error}</Text>
            </View>
          ) : nyRows.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {query.trim()
                  ? 'No searches match these filters.'
                  : 'No recent search records found.'}
              </Text>
            </View>
          ) : (
            nyRows.map(row => {
              const meta = row.status ? searchStatusMeta(row.status) : null;
              return (
                <View key={row.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.address}>{row.address}</Text>
                    {meta ? (
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: meta.bg },
                        ]}
                      >
                        <Text
                          style={[styles.statusText, { color: meta.color }]}
                        >
                          {meta.label}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.dateRow}>
                    <Image source={icClock} style={styles.clockIcon} />
                    <Text style={styles.dateText}>
                      {row.when} • {row.borough}
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.actions}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={[
                        styles.actionBtn,
                        styles.actionPrimary,
                        !row.lot && styles.actionDisabled,
                      ]}
                      disabled={!row.lot}
                      onPress={() =>
                        row.lot && rootNav.navigate('NycProperty', row.lot)
                      }
                    >
                      <Image source={icEye} style={styles.actionIconPrimary} />
                      <Text style={styles.actionTextPrimary}>View</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={[
                        styles.actionBtn,
                        styles.actionSecondary,
                        !row.downloadLink && styles.actionDisabled,
                      ]}
                      disabled={!row.downloadLink || downloadingId !== null}
                      onPress={() => onNyDownload(row)}
                    >
                      {downloadingId === row.id ? (
                        <ActivityIndicator
                          size="small"
                          color={appColors.coffeeLight}
                          style={styles.actionIconSecondary}
                        />
                      ) : (
                        <Image
                          source={icDownload}
                          style={styles.actionIconSecondary}
                        />
                      )}
                      <Text style={styles.actionTextSecondary}>Download</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )
        ) : loading ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(40) }}
          />
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {query.trim() || range.fromDatetime
                ? 'No searches match these filters.'
                : 'No search history yet.'}
            </Text>
          </View>
        ) : (
          items.map(item => {
            const liveOverride =
              item.searchId && item.searchId === liveSearch.searchId
                ? liveSearch.status
                : item.status;
            const meta = searchStatusMeta(liveOverride);
            // Downloadable once there's a link, or when a link can still be
            // looked up (search not failed/stopped).
            const canDownload =
              !!(item.downloadLink || resolvedLinks[item.id]) ||
              (!!item.searchId &&
                liveOverride !== 'FAILED' &&
                liveOverride !== 'STOPPED');
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.address}>{item.address}</Text>
                  <View
                    style={[styles.statusPill, { backgroundColor: meta.bg }]}
                  >
                    <Text style={[styles.statusText, { color: meta.color }]}>
                      {meta.label}
                    </Text>
                  </View>
                </View>

                <View style={styles.dateRow}>
                  <Image source={icClock} style={styles.clockIcon} />
                  <Text style={styles.dateText}>{item.when}</Text>
                </View>

                <View style={styles.divider} />

                <View style={styles.actions}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.actionBtn, styles.actionPrimary]}
                    onPress={() =>
                      rootNav.navigate('PropertyReport', {
                        address: item.address,
                        when: item.when,
                        searchId: item.searchId,
                      })
                    }
                  >
                    <Image source={icEye} style={styles.actionIconPrimary} />
                    <Text style={styles.actionTextPrimary}>View report</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[
                      styles.actionBtn,
                      styles.actionSecondary,
                      !canDownload && styles.actionDisabled,
                    ]}
                    disabled={!canDownload || downloadingId !== null}
                    onPress={() => onDownload(item)}
                  >
                    {downloadingId === item.id ? (
                      <ActivityIndicator
                        size="small"
                        color={appColors.coffeeLight}
                        style={styles.actionIconSecondary}
                      />
                    ) : (
                      <Image
                        source={icDownload}
                        style={styles.actionIconSecondary}
                      />
                    )}
                    <Text style={styles.actionTextSecondary}>Download</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
        {!isNY && loadingMore ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(4), marginBottom: scaleWidth(14) }}
          />
        ) : null}
      </ScrollView>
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
  empty: { alignItems: 'center', marginTop: scaleWidth(50) },
  emptyText: { ...typography(500, 14, 'gray'), fontWeight: '500' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(16),
  },
  menuBtn: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  menuIcon: {
    width: scaleWidth(20),
    height: scaleWidth(20),
    tintColor: appColors.coffeeDark,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    ...typography(700, 18, 'coffeeDark'),
    fontWeight: '700',
  },
  filterBtn: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  filterIcon: {
    width: scaleWidth(20),
    height: scaleWidth(20),
    tintColor: appColors.white,
  },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: scaleWidth(50),
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(14),
    marginBottom: scaleWidth(16),
    ...shadow,
    shadowOpacity: 0.05,
  },
  searchIcon: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.gray,
    marginRight: scaleWidth(10),
  },
  searchText: {
    flex: 1,
    ...typography('regular', 15, 'coffeeDark'),
    padding: 0,
  },

  rangeWrap: { marginTop: scaleWidth(-4), marginBottom: scaleWidth(16) },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    marginBottom: scaleWidth(14),
    ...shadow,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  address: {
    flex: 1,
    ...typography(700, 15, 'coffeeDark'),
    fontWeight: '700',
  },
  statusPill: {
    backgroundColor: 'rgba(30,135,75,0.12)',
    borderRadius: scaleWidth(8),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(5),
    marginLeft: scaleWidth(10),
  },
  statusText: {
    ...typography(700, 11, 'success'),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: scaleWidth(10),
  },
  clockIcon: {
    width: scaleWidth(14),
    height: scaleWidth(14),
    tintColor: appColors.gray,
    marginRight: scaleWidth(6),
  },
  dateText: {
    ...typography('regular', 12, 'gray'),
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(61,32,20,0.07)',
    marginVertical: scaleWidth(14),
  },
  actions: {
    flexDirection: 'row',
  },
  actionBtn: {
    flex: 1,
    height: scaleWidth(42),
    borderRadius: scaleWidth(10),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPrimary: {
    backgroundColor: 'rgba(94,23,23,0.07)',
    marginRight: scaleWidth(6),
  },
  actionSecondary: {
    backgroundColor: 'rgba(61,32,20,0.05)',
    marginLeft: scaleWidth(6),
  },
  actionDisabled: {
    opacity: 0.45,
  },
  actionIconPrimary: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.maroon,
    marginRight: scaleWidth(7),
  },
  actionTextPrimary: {
    ...typography(600, 13, 'maroon'),
    fontWeight: '600',
  },
  actionIconSecondary: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.coffeeLight,
    marginRight: scaleWidth(7),
  },
  actionTextSecondary: {
    ...typography(600, 13, 'coffeeLight'),
    fontWeight: '600',
  },
});
