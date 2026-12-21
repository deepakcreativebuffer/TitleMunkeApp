import React, { useCallback, useRef, useState } from 'react';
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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import type { AppScreenProps } from '../../types';
import { useDrawer } from '../../context/DrawerContext';
import { useAppSelector } from '../../store';
import { userRoleSelector } from '../../slices';
import { CurrentUserAvatar } from '../../components/CurrentUserAvatar';
import { ExplorePlanLimitModal } from '../../components/ExplorePlanLimitModal';
import { usePlanLimit } from '../../hooks/usePlanLimit';
import {
  extractNycResults,
  NycPagination,
  searchByBBL,
  searchByDocumentType,
  searchByPartyName,
  searchByStreet,
  searchByZipcode,
} from '../../api/nyc.api';
import { bblString, lotFromRow, rowBorough, rowLatLng } from '../../utils/nyc';
import { errorMessage } from '../../utils/notify';
import {
  AdvancedPayload,
  BblForm,
  DocumentForm,
  PartyNameForm,
  StreetForm,
  ZipForm,
} from './AdvancedSearchForms';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icPin = require('../../assets/images/ic-pin.png');
const icEye = require('../../assets/images/ic-eye.png');
const icFilter = require('../../assets/images/ic-filter.png');

type Tab = 'street' | 'bbl' | 'zip' | 'document' | 'partyName';

// Same tabs and order as web AdvancedSearch/index.jsx `filterTypes`.
const TABS: { id: Tab; label: string }[] = [
  { id: 'street', label: 'Street Search' },
  { id: 'bbl', label: 'BBL Search' },
  { id: 'zip', label: 'ZIP Code Search' },
  { id: 'document', label: 'Document Search' },
  { id: 'partyName', label: 'Party Name' },
];

const SEARCH: Record<Tab, (p: any) => Promise<unknown>> = {
  street: searchByStreet,
  bbl: searchByBBL,
  zip: searchByZipcode,
  document: searchByDocumentType,
  partyName: searchByPartyName,
};

type TabState = {
  results: any[] | null;
  pagination: NycPagination;
  lastPayload: AdvancedPayload | null;
  error?: string | null;
};

const EMPTY_PAGE: NycPagination = {
  current_page: 1,
  per_page: 20,
  total_count: 0,
};
const blankTab = (): TabState => ({
  results: null,
  pagination: EMPTY_PAGE,
  lastPayload: null,
});

const na = (v: unknown) =>
  v === null || v === undefined || String(v).trim() === '' ? 'N/A' : String(v);

/**
 * NYC Advanced Property Search (web components/AdvancedSearch): Street, BBL,
 * ZIP, Document and Party Name searches on the NYC dataset API, 20 per page,
 * results kept per tab, map of results, "View Report" → NYC property
 * (Document results open with fromDoc, like the web).
 */
export const AdvancedSearchScreen = ({
  navigation,
}: AppScreenProps<'AdvancedSearch'>) => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const role = useAppSelector(userRoleSelector);
  const isBrokerOrAgent = role === 'broker' || role === 'agent';
  const plan = usePlanLimit();

  const [tab, setTab] = useState<Tab>('street');
  const [tabs, setTabs] = useState<Record<Tab, TabState>>(() => ({
    street: blankTab(),
    bbl: blankTab(),
    zip: blankTab(),
    document: blankTab(),
    partyName: blankTab(),
  }));
  const [loadingTab, setLoadingTab] = useState<Tab | null>(null);
  const reqIds = useRef<Record<Tab, number>>({
    street: 0,
    bbl: 0,
    zip: 0,
    document: 0,
    partyName: 0,
  });
  const scrollRef = useRef<ScrollView>(null);
  const resultsY = useRef(0);

  const current = tabs[tab];
  const loading = loadingTab === tab;

  const runSearch = useCallback(
    async (which: Tab, payload: AdvancedPayload, page = 1) => {
      const id = ++reqIds.current[which];
      setLoadingTab(which);
      setTabs(prev => ({
        ...prev,
        [which]: {
          ...prev[which],
          results: page === 1 ? null : prev[which].results,
          lastPayload: payload,
          error: null,
        },
      }));
      // Bring the results into view (the form is tall on a phone).
      setTimeout(
        () =>
          scrollRef.current?.scrollTo({
            y: Math.max(0, resultsY.current - scaleWidth(12)),
            animated: true,
          }),
        50,
      );
      try {
        const res = await SEARCH[which]({ ...payload, current_page: page });
        if (id !== reqIds.current[which]) {
          return;
        }
        const { results, pagination } = extractNycResults(res, page);
        setTabs(prev => ({
          ...prev,
          [which]: { results, pagination, lastPayload: payload, error: null },
        }));
      } catch (e) {
        if (id !== reqIds.current[which]) {
          return;
        }
        setTabs(prev => ({
          ...prev,
          [which]: {
            results: [],
            pagination: EMPTY_PAGE,
            lastPayload: payload,
            error: errorMessage(e, 'Search failed. Please try again.'),
          },
        }));
      } finally {
        if (id === reqIds.current[which]) {
          setLoadingTab(l => (l === which ? null : l));
        }
      }
    },
    [],
  );

  const onSearch = (p: AdvancedPayload) => runSearch(tab, p, 1);

  const { pagination, results, lastPayload } = current;
  const totalPages = Math.max(
    1,
    Math.ceil(pagination.total_count / pagination.per_page),
  );
  const offset = (pagination.current_page - 1) * pagination.per_page;
  const found = pagination.total_count || (results ? results.length : 0);
  const mappable = (results ?? []).filter(r => rowLatLng(r));

  const openMap = () =>
    navigation.navigate('SearchMap', {
      // Only rows with coordinates, like the web ResultsMap.
      items: mappable.map((r, i) => {
        const c = rowLatLng(r)!;
        return {
          id: String(r.id ?? bblString(r) ?? i) + `_${i}`,
          address: r.address || r.street_name || bblString(r) || 'N/A',
          when: rowBorough(r),
          status: 'SUCCESS',
          latitude: c.latitude,
          longitude: c.longitude,
          nyc: lotFromRow(r, { fromDoc: tab === 'document' }) ?? undefined,
        };
      }),
    });

  const openRow = (row: any) => {
    const lot = lotFromRow(row, { fromDoc: tab === 'document' });
    if (lot) {
      navigation.navigate('NycProperty', lot);
    }
  };

  const formProps = (t: Tab) => ({ onSearch, loading: loadingTab === t });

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
          <Text style={styles.headerTitle}>Advanced Search</Text>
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

        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroIconWrap}>
              <Image source={icFilter} style={styles.heroIcon} />
            </View>
            {isBrokerOrAgent ? (
              <View style={styles.scopeTag}>
                <Text style={styles.scopeText}>Only for NYC</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.heroTitle}>Advanced Property Search</Text>
          <Text style={styles.heroSub}>
            Select a specific criteria below to pinpoint exact real estate
            records, documents, or property data across NYC.
          </Text>
        </View>

        {/* Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
          style={styles.tabsWrap}
        >
          {TABS.map(t => {
            const active = t.id === tab;
            return (
              <TouchableOpacity
                key={t.id}
                activeOpacity={0.85}
                onPress={() => setTab(t.id)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Forms stay mounted so each tab keeps what was typed. */}
        <View style={styles.formCard}>
          <View style={tab === 'street' ? null : styles.hidden}>
            <StreetForm {...formProps('street')} />
          </View>
          <View style={tab === 'bbl' ? null : styles.hidden}>
            <BblForm {...formProps('bbl')} />
          </View>
          <View style={tab === 'zip' ? null : styles.hidden}>
            <ZipForm {...formProps('zip')} />
          </View>
          <View style={tab === 'document' ? null : styles.hidden}>
            <DocumentForm {...formProps('document')} />
          </View>
          <View style={tab === 'partyName' ? null : styles.hidden}>
            <PartyNameForm {...formProps('partyName')} />
          </View>
          <Text style={styles.note}>
            <Text style={styles.noteBold}>Note: </Text>
            NYC ACRIS may temporarily deny access due to network-level traffic
            restrictions. If this happens, try switching networks (e.g., Wi-Fi
            to mobile data).
          </Text>
        </View>

        {/* Results */}
        <View
          onLayout={e => {
            resultsY.current = e.nativeEvent.layout.y;
          }}
        >
          <View style={styles.resultsHead}>
            <Text style={styles.resultsTitle}>Advanced Search Results</Text>
            <View style={styles.resultsRight}>
              <View style={styles.countPill}>
                <Text style={styles.countText}>{found} properties found</Text>
              </View>
              <TouchableOpacity
                style={[styles.mapBtn, !mappable.length && styles.dim]}
                disabled={!mappable.length}
                onPress={openMap}
              >
                <Image source={icPin} style={styles.mapIcon} />
              </TouchableOpacity>
            </View>
          </View>

          {loading && !results?.length ? (
            <View style={styles.stateCard}>
              <ActivityIndicator size="large" color={appColors.maroon} />
              <Text style={styles.stateTitle}>Searching records...</Text>
            </View>
          ) : current.error ? (
            <View style={styles.stateCard}>
              <Text style={styles.errorText}>{current.error}</Text>
              {lastPayload ? (
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() =>
                    runSearch(tab, lastPayload, pagination.current_page)
                  }
                >
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : results === null ? (
            <View style={styles.stateCard}>
              <Text style={styles.stateText}>
                Fill in the search above to find NYC properties.
              </Text>
            </View>
          ) : results.length === 0 ? (
            <View style={styles.stateCard}>
              <Text style={styles.stateText}>
                No results found for your search.
              </Text>
            </View>
          ) : (
            <View style={loading ? styles.dim : null}>
              {results.map((row, i) => (
                <ResultCard
                  key={`${row.id ?? bblString(row) ?? 'r'}_${i}`}
                  row={row}
                  sr={offset + i + 1}
                  tab={tab}
                  showDocCount={isBrokerOrAgent}
                  onOpen={() => openRow(row)}
                />
              ))}
            </View>
          )}

          {/* Pagination (20 per page, like the web) */}
          {pagination.total_count > 0 && results && results.length > 0 ? (
            <View style={styles.pager}>
              <Text style={styles.pagerInfo}>
                Showing {offset + 1} to{' '}
                {Math.min(
                  pagination.current_page * pagination.per_page,
                  pagination.total_count,
                )}{' '}
                of {pagination.total_count} results
              </Text>
              <View style={styles.pagerRow}>
                <TouchableOpacity
                  style={[
                    styles.pageBtn,
                    (pagination.current_page <= 1 || loading) && styles.dim,
                  ]}
                  disabled={
                    pagination.current_page <= 1 || loading || !lastPayload
                  }
                  onPress={() =>
                    lastPayload &&
                    runSearch(tab, lastPayload, pagination.current_page - 1)
                  }
                >
                  <Text style={styles.pageBtnText}>‹ Prev</Text>
                </TouchableOpacity>
                <Text style={styles.pageText}>
                  Page {pagination.current_page} of {totalPages}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.pageBtn,
                    (pagination.current_page >= totalPages || loading) &&
                      styles.dim,
                  ]}
                  disabled={
                    pagination.current_page >= totalPages ||
                    loading ||
                    !lastPayload
                  }
                  onPress={() =>
                    lastPayload &&
                    runSearch(tab, lastPayload, pagination.current_page + 1)
                  }
                >
                  <Text style={styles.pageBtnText}>Next ›</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <ExplorePlanLimitModal
        screen="AdvancedSearch"
        limitReached={plan.limitReached}
      />
    </ImageBackground>
  );
};

// One result row, with the columns the web table shows for each tab.
const ResultCard = ({
  row,
  sr,
  tab,
  showDocCount,
  onOpen,
}: {
  row: any;
  sr: number;
  tab: Tab;
  showDocCount: boolean;
  onOpen: () => void;
}) => {
  const bbl = bblString(row) || 'N/A';
  const canOpen = !!lotFromRow(row);
  let title: string;
  let lines: [string, string][];
  if (tab === 'partyName') {
    title = na(row.name || row.partyName);
    lines = [
      ['Party Type', na(row.party_type || row.partyType)],
      ['Doc Type', na(row.doc__type_description || row.documentType)],
      ['BBL', bbl],
    ];
  } else if (tab === 'document') {
    title = na(row.address || row.street_name);
    lines = [
      ['Borough', rowBorough(row)],
      ...(showDocCount
        ? ([['Document Count', na(row.document_count ?? row.doc_count)]] as [
            string,
            string,
          ][])
        : []),
      ['BBL', bbl],
    ];
  } else {
    title = na(row.address || row.street_name);
    lines = [
      ['Owner Name', na(row.ownername || row.ownerName || row.owner_name)],
      ['Purchase Date', na(row.purchase_date || row.purchaseDate)],
      ['Borough', rowBorough(row)],
      ['BBL', bbl],
    ];
  }
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={styles.card}
      disabled={!canOpen}
      onPress={onOpen}
    >
      <Text style={styles.sr}>#{sr}</Text>
      <Text style={styles.cardTitle}>{title}</Text>
      {lines.map(([k, v]) => (
        <View key={k} style={styles.kv}>
          <Text style={styles.kvLabel}>{k}</Text>
          <Text style={styles.kvValue} numberOfLines={2}>
            {v}
          </Text>
        </View>
      ))}
      <View style={styles.viewRow}>
        <Image source={icEye} style={styles.viewIcon} />
        <Text style={styles.viewText}>
          {canOpen ? 'View Report' : 'Lot details unavailable'}
        </Text>
      </View>
    </TouchableOpacity>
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
  hidden: { display: 'none' },
  dim: { opacity: 0.45 },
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
  hero: {
    backgroundColor: '#F1EAE3',
    borderRadius: scaleWidth(18),
    padding: scaleWidth(18),
    borderWidth: 1,
    borderColor: '#EAE2DB',
    marginBottom: scaleWidth(14),
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroIconWrap: {
    width: scaleWidth(40),
    height: scaleWidth(40),
    borderRadius: scaleWidth(12),
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIcon: {
    width: scaleWidth(20),
    height: scaleWidth(20),
    tintColor: appColors.maroon,
  },
  scopeTag: {
    backgroundColor: '#4C0D0D',
    borderRadius: scaleWidth(20),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(5),
  },
  scopeText: { ...typography(600, 11.5, 'white'), fontWeight: '600' },
  heroTitle: {
    ...typography(700, 20, 'maroon'),
    fontWeight: '700',
    marginTop: scaleWidth(12),
  },
  heroSub: {
    ...typography('regular', 13, 'gray'),
    marginTop: scaleWidth(4),
    lineHeight: scaleWidth(19),
  },
  tabsWrap: { marginBottom: scaleWidth(12), marginHorizontal: -scaleWidth(20) },
  tabs: { paddingHorizontal: scaleWidth(20) },
  tab: {
    paddingHorizontal: scaleWidth(16),
    paddingVertical: scaleWidth(9),
    borderRadius: scaleWidth(10),
    marginRight: scaleWidth(8),
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(61,32,20,0.06)',
  },
  tabActive: {
    backgroundColor: appColors.white,
    borderColor: 'rgba(94,23,23,0.25)',
    ...shadow,
  },
  tabText: { ...typography(500, 13.5, 'gray'), fontWeight: '500' },
  tabTextActive: { color: appColors.maroon, fontWeight: '700' },
  formCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(20),
    padding: scaleWidth(18),
    marginBottom: scaleWidth(20),
    zIndex: 10,
    ...shadow,
  },
  note: {
    ...typography('regular', 11.5, 'gray'),
    textAlign: 'center',
    marginTop: scaleWidth(12),
    lineHeight: scaleWidth(16),
  },
  noteBold: { color: appColors.maroon, fontWeight: '700' },
  resultsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(12),
  },
  resultsTitle: {
    ...typography(700, 16, 'coffeeDark'),
    fontWeight: '700',
    flex: 1,
  },
  resultsRight: { flexDirection: 'row', alignItems: 'center' },
  countPill: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(20),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(5),
    marginRight: scaleWidth(8),
  },
  countText: { ...typography(500, 11.5, 'gray'), fontWeight: '500' },
  mapBtn: {
    width: scaleWidth(36),
    height: scaleWidth(36),
    borderRadius: scaleWidth(18),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.white,
  },
  stateCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    paddingVertical: scaleWidth(32),
    paddingHorizontal: scaleWidth(20),
    alignItems: 'center',
    ...shadow,
  },
  stateTitle: {
    ...typography(600, 14, 'maroon'),
    fontWeight: '600',
    marginTop: scaleWidth(12),
  },
  stateText: { ...typography('regular', 13, 'gray'), textAlign: 'center' },
  errorText: { ...typography(500, 14, 'error'), textAlign: 'center' },
  retryBtn: {
    marginTop: scaleWidth(14),
    backgroundColor: appColors.maroon,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(18),
    paddingVertical: scaleWidth(10),
  },
  retryText: { ...typography(600, 14, 'white'), fontWeight: '600' },
  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    marginBottom: scaleWidth(12),
    ...shadow,
  },
  sr: { ...typography(500, 10, 'gray'), fontWeight: '500' },
  cardTitle: {
    ...typography(700, 15, 'coffeeDark'),
    fontWeight: '700',
    marginTop: 2,
    marginBottom: scaleWidth(6),
  },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: scaleWidth(3),
  },
  kvLabel: { ...typography('regular', 12, 'gray') },
  kvValue: {
    ...typography(600, 12, 'coffeeDark'),
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
    marginLeft: scaleWidth(12),
  },
  viewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: scaleWidth(10),
    paddingTop: scaleWidth(10),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.07)',
  },
  viewIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.maroon,
    marginRight: scaleWidth(8),
  },
  viewText: { ...typography(600, 13, 'maroon'), fontWeight: '600' },
  pager: { marginTop: scaleWidth(6), alignItems: 'center' },
  pagerInfo: {
    ...typography('regular', 12, 'gray'),
    marginBottom: scaleWidth(10),
  },
  pagerRow: { flexDirection: 'row', alignItems: 'center' },
  pageBtn: {
    borderWidth: 1,
    borderColor: '#EAE2DB',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(8),
  },
  pageBtnText: { ...typography(600, 13, 'maroon'), fontWeight: '600' },
  pageText: {
    ...typography(600, 13, 'maroon'),
    fontWeight: '600',
    marginHorizontal: scaleWidth(14),
  },
});
