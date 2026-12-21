import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import type { AppScreenProps } from '../../types';
import { useDrawer } from '../../context/DrawerContext';
import { CurrentUserAvatar } from '../../components/CurrentUserAvatar';
import { getFlaggedProperties } from '../../api/userAdmin.api';
import { errorMessage } from '../../utils/notify';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icSearch = require('../../assets/images/ic-search.png');
const icEye = require('../../assets/images/ic-eye.png');
const icChevron = require('../../assets/images/ic-chevron.png');

// Same as the web (Admin/flagged-properties.jsx): 25 per page, cursor paging,
// address search debounced 450ms.
const LIMIT = 25;
const DEBOUNCE_MS = 450;

const fmt = (raw?: string | number): string => {
  if (!raw) {
    return '--';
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

export const FlaggedPropertiesScreen = ({
  navigation,
}: AppScreenProps<'FlaggedProperties'>) => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const scrollRef = useRef<ScrollView>(null);

  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  // tokens[i] is the cursor that loads page i (page 0 has none).
  const [tokens, setTokens] = useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [rows, setRows] = useState<any[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Debounce the search box; a new search starts again from page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = query.trim();
      setSearch(prev => {
        if (prev !== next) {
          setTokens([null]);
          setPageIndex(0);
        }
        return next;
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  const token = tokens[pageIndex] ?? null;
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    getFlaggedProperties({ limit: LIMIT, nextToken: token, search })
      .then((res: any) => {
        if (!alive) {
          return;
        }
        const list = res?.data ?? res?.items ?? [];
        setRows(Array.isArray(list) ? list : []);
        setHasMore(Boolean(res?.pagination?.hasMore));
        setNextToken(res?.pagination?.nextToken ?? null);
      })
      .catch(e => {
        if (alive) {
          setRows([]);
          setError(errorMessage(e, 'Failed to load flagged properties.'));
        }
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [token, search, reloadKey]);

  const goNext = useCallback(() => {
    if (!hasMore || !nextToken) {
      return;
    }
    setTokens(prev => [...prev.slice(0, pageIndex + 1), nextToken]);
    setPageIndex(i => i + 1);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [hasMore, nextToken, pageIndex]);

  const goPrev = useCallback(() => {
    setPageIndex(i => Math.max(0, i - 1));
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  const openReport = (row: any) =>
    navigation.navigate('PropertyReport', {
      address: row.address ?? '',
      when: fmt(row.createdAt ?? row.created_at),
      searchId: String(row.search_id ?? row.searchId ?? row.id ?? ''),
    });

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
      />
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + scaleWidth(10) },
          { paddingBottom: insets.bottom + scaleWidth(110) },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.iconBtnSquare}
            activeOpacity={0.8}
            onPress={openDrawer}
          >
            <Image source={icMenu} style={styles.headerIcon} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Flagged Properties</Text>
          <TouchableOpacity
            style={styles.iconBtnCircle}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('EditProfile')}
          >
            <CurrentUserAvatar
              size={scaleWidth(44)}
              fallbackIconStyle={styles.headerIcon}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Flagged Properties</Text>
          <View style={styles.paBadge}>
            <Text style={styles.paBadgeText}>PA</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Properties with document discrepancies requiring manual verification.
        </Text>

        {/* Search */}
        <View style={styles.searchBox}>
          <Image source={icSearch} style={styles.searchIcon} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search by address..."
            placeholderTextColor={appColors.gray}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
              <Text style={styles.clear}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(40) }}
          />
        ) : error ? (
          <View style={styles.empty}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              activeOpacity={0.85}
              onPress={() => setReloadKey(k => k + 1)}
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No search history found.</Text>
          </View>
        ) : (
          rows.map((row, i) => (
            <View
              key={String(row.id ?? row.search_id ?? i)}
              style={styles.card}
            >
              <View style={styles.cardTop}>
                <Text style={styles.srNo}>#{pageIndex * LIMIT + i + 1}</Text>
                <View style={styles.regionTag}>
                  <Text style={styles.regionText}>{row.region || 'PA'}</Text>
                </View>
              </View>
              <Text style={styles.address} numberOfLines={3}>
                {row.address || '--'}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                Search ID: {row.search_id ?? '--'}
              </Text>
              <View style={styles.datesRow}>
                <View style={styles.dateCol}>
                  <Text style={styles.dateLabel}>Created At</Text>
                  <Text style={styles.dateValue}>
                    {fmt(row.createdAt ?? row.created_at)}
                  </Text>
                </View>
                <View style={styles.dateCol}>
                  <Text style={styles.dateLabel}>Updated At</Text>
                  <Text style={styles.dateValue}>
                    {fmt(row.updatedAt ?? row.updated_at)}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.viewBtn}
                activeOpacity={0.85}
                onPress={() => openReport(row)}
              >
                <Image source={icEye} style={styles.viewIcon} />
                <Text style={styles.viewText}>View</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        {/* Pagination */}
        {!error && (pageIndex > 0 || hasMore) ? (
          <View style={styles.pager}>
            <TouchableOpacity
              style={[styles.pageBtn, pageIndex === 0 && styles.pageBtnOff]}
              disabled={pageIndex === 0 || loading}
              onPress={goPrev}
            >
              <Image
                source={icChevron}
                style={[styles.pageIcon, styles.flip]}
              />
            </TouchableOpacity>
            <Text style={styles.pageText}>
              Page {pageIndex + 1} ({rows.length} records)
            </Text>
            <TouchableOpacity
              style={[styles.pageBtn, !hasMore && styles.pageBtnOff]}
              disabled={!hasMore || loading}
              onPress={goNext}
            >
              <Image source={icChevron} style={styles.pageIcon} />
            </TouchableOpacity>
          </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(16),
  },
  iconBtnSquare: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  iconBtnCircle: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(44),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  headerIcon: {
    width: scaleWidth(22),
    height: scaleWidth(22),
    tintColor: appColors.maroon,
  },
  headerTitle: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },

  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { ...typography(700, 20, 'coffeeDark'), fontWeight: '700' },
  paBadge: {
    marginLeft: scaleWidth(8),
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(2),
    borderRadius: scaleWidth(6),
    backgroundColor: 'rgba(94,23,23,0.1)',
  },
  paBadgeText: { ...typography(700, 12, 'maroon'), fontWeight: '700' },
  subtitle: {
    ...typography('regular', 13, 'coffeeLight'),
    marginTop: scaleWidth(4),
    marginBottom: scaleWidth(14),
  },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(12),
    borderWidth: 1.2,
    borderColor: appColors.inputBorder,
    paddingHorizontal: scaleWidth(12),
    height: scaleWidth(46),
    marginBottom: scaleWidth(16),
  },
  searchIcon: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.gray,
    marginRight: scaleWidth(8),
  },
  searchInput: {
    flex: 1,
    ...typography('regular', 14, 'coffeeDark'),
    paddingVertical: 0,
  },
  clear: { ...typography(600, 14, 'gray') },

  empty: { alignItems: 'center', marginTop: scaleWidth(50) },
  emptyText: { ...typography(500, 14, 'gray'), fontWeight: '500' },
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

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    marginBottom: scaleWidth(12),
    ...shadow,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: scaleWidth(6),
  },
  srNo: { ...typography(600, 12, 'gray'), fontWeight: '600' },
  regionTag: {
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(2),
    borderRadius: scaleWidth(6),
    backgroundColor: 'rgba(152,117,85,0.13)',
  },
  regionText: { ...typography(600, 11, 'coffeeLight'), fontWeight: '600' },
  address: { ...typography(700, 15, 'coffeeDark'), fontWeight: '700' },
  meta: {
    ...typography('regular', 12, 'gray'),
    marginTop: scaleWidth(4),
  },
  datesRow: { flexDirection: 'row', marginTop: scaleWidth(12) },
  dateCol: { flex: 1 },
  dateLabel: { ...typography(500, 11, 'gray'), fontWeight: '500' },
  dateValue: {
    ...typography(600, 12, 'coffeeDark'),
    fontWeight: '600',
    marginTop: scaleWidth(2),
  },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scaleWidth(14),
    height: scaleWidth(40),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.maroon,
  },
  viewIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.white,
    marginRight: scaleWidth(6),
  },
  viewText: { ...typography(600, 14, 'white'), fontWeight: '600' },

  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: scaleWidth(6),
  },
  pageBtn: {
    width: scaleWidth(40),
    height: scaleWidth(40),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  pageBtnOff: { opacity: 0.4 },
  pageIcon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.coffeeDark,
  },
  flip: { transform: [{ scaleX: -1 }] },
  pageText: { ...typography(600, 13, 'coffeeDark'), fontWeight: '600' },
});
