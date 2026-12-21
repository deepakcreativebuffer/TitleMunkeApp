import React, { useCallback, useMemo, useState } from 'react';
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
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { appColors, typography, scaleWidth } from '../../global';
import { AppStackParamList } from '../../types';
import { useDrawer } from '../../context/DrawerContext';
import { useAppSelector } from '../../store';
import { userProfileSelector } from '../../slices';
import { useFetch } from '../../hooks';
import { CurrentUserAvatar } from '../../components/CurrentUserAvatar';
import { shareCsvInApp } from '../../utils/documents';
import {
  BUSINESS,
  BusinessKind,
  BusinessRow,
  businessDetailRoute,
  extractBusinessPage,
  fetchMetrics,
} from './businessLists';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icProfile = require('../../assets/images/ic-profile.png');
const icPeople = require('../../assets/images/ic-people.png');
const icList = require('../../assets/images/ic-list.png');
const icClock = require('../../assets/images/ic-clock.png');
const icDownload = require('../../assets/images/ic-download.png');

type TabKey = 'organisation' | 'broker' | 'agent';

const TIME_FILTERS = [
  { key: 'all_time', label: 'All Time' },
  { key: 'this_month', label: 'This Month' },
  { key: 'this_week', label: 'This Week' },
];

const TAB_KIND: Record<TabKey, BusinessKind> = {
  organisation: 'adminOrg',
  broker: 'adminBroker',
  agent: 'adminAgent',
};

// Like the web dashboard: 5 rows per tab, "View More" opens the full list.
const DASHBOARD_LIMIT = 5;

export const AdminDashboard = () => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const profile = useAppSelector(userProfileSelector);
  const firstName = profile?.name || profile?.email?.split('@')[0] || 'admin';

  const [filter, setFilter] = useState('all_time');
  const [tab, setTab] = useState<TabKey>('organisation');

  // KPIs
  // Web sends the user's timezone with every dashboard call.
  const metricsFetcher = useCallback(
    () => fetchMetrics('admin', filter),
    [filter],
  );
  const { data: rawMetrics } = useFetch(metricsFetcher, [filter]);
  const m = useMemo(
    () => (rawMetrics as any)?.data ?? rawMetrics ?? {},
    [rawMetrics],
  );
  const kpis = [
    { label: 'Total Organization', value: m.ORGANISATION ?? 0, icon: icPeople },
    { label: 'Total Brokers', value: m.BROKER ?? 0, icon: icPeople },
    { label: 'Total Agents', value: m.AGENT ?? 0, icon: icProfile },
    { label: 'Total Counties', value: m.totalCounties ?? 0, icon: icList },
    { label: 'Demo Requests', value: m.demoRequestCount ?? 0, icon: icClock },
  ];

  // Business list for the active tab (first 5 rows, like the web).
  const kind = TAB_KIND[tab];
  const listFetcher = useCallback(
    () =>
      BUSINESS[kind]
        .list({ filter, limit: DASHBOARD_LIMIT })
        .then(res => extractBusinessPage(res).items.slice(0, DASHBOARD_LIMIT)),
    [kind, filter],
  );
  const { data: listData, loading } = useFetch<any[]>(listFetcher, [
    kind,
    filter,
  ]);
  const rows = useMemo(() => listData ?? [], [listData]);

  const totalBusiness =
    tab === 'organisation'
      ? m.organisationRevenueResults
      : tab === 'broker'
      ? m.brokerRevenueResults
      : m.agentRevenueResults;

  // Web dashboard CSV: the rows shown, with that table's columns.
  const onExport = useCallback(() => {
    const cfg = BUSINESS[kind];
    shareCsvInApp(
      `admin-${tab}-${filter}.csv`,
      cfg.csvHeaders,
      rows.map((r: any, i: number) => cfg.csvRow(r, i)),
    ).catch(() => Alert.alert('Export failed', 'Could not generate the CSV.'));
  }, [rows, tab, filter, kind]);

  const openDetail = (item: any) => {
    const target = businessDetailRoute(kind, item);
    if (target) {
      (navigation.navigate as any)(target.name, target.params);
    }
  };

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
        translucent={false}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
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
          <Text style={styles.headerTitle}>Dashboard</Text>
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

        <Text style={styles.greeting}>Hi, {firstName} 👋</Text>

        {/* Time filter */}
        <View style={styles.timeRow}>
          {TIME_FILTERS.map(f => {
            const on = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                activeOpacity={0.85}
                onPress={() => setFilter(f.key)}
                style={[styles.timeChip, on && styles.timeChipOn]}
              >
                <Text style={[styles.timeText, on && styles.timeTextOn]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* KPI cards */}
        <View style={styles.kpiGrid}>
          {kpis.map(k => (
            <View key={k.label} style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel} numberOfLines={2}>
                  {k.label}
                </Text>
                <View style={styles.kpiBadge}>
                  <Image source={k.icon} style={styles.kpiIcon} />
                </View>
              </View>
              <Text style={styles.kpiValue}>{k.value}</Text>
            </View>
          ))}
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          {(['organisation', 'broker', 'agent'] as TabKey[]).map(t => {
            const active = tab === t;
            return (
              <TouchableOpacity
                key={t}
                activeOpacity={0.85}
                onPress={() => setTab(t)}
                style={[styles.tabChip, active && styles.tabChipActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t === 'organisation'
                    ? 'Organization'
                    : t === 'broker'
                    ? 'Brokers'
                    : 'Agents'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Total business + export */}
        <View style={styles.businessRow}>
          <View style={styles.businessLeft}>
            <Text style={styles.businessLabel}>Total Business</Text>
            <Text style={styles.businessValue}>${totalBusiness ?? 0}</Text>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.exportBtn}
              activeOpacity={0.85}
              onPress={onExport}
            >
              <Image source={icDownload} style={styles.exportIcon} />
              <Text style={styles.exportText}>CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.exportBtn, styles.moreBtn]}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate('BusinessList', { kind, filter })
              }
            >
              <Text style={styles.exportText}>View More</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* List */}
        {loading && rows.length === 0 ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(30) }}
          />
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No records found.</Text>
          </View>
        ) : (
          <View style={styles.card}>
            {rows.map((item: any, i: number) => (
              <View key={item.id ?? i}>
                {i > 0 ? <View style={styles.divider} /> : null}
                <BusinessRow
                  kind={kind}
                  item={item}
                  index={i}
                  onPress={
                    businessDetailRoute(kind, item)
                      ? () => openDetail(item)
                      : undefined
                  }
                />
              </View>
            ))}
          </View>
        )}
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
    marginBottom: scaleWidth(14),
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
    width: scaleWidth(20),
    height: scaleWidth(20),
    tintColor: appColors.coffeeDark,
  },
  headerTitle: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },
  greeting: {
    ...typography(700, 22, 'coffeeDark'),
    fontWeight: '700',
    marginBottom: scaleWidth(14),
  },

  timeRow: { flexDirection: 'row', marginBottom: scaleWidth(16) },
  timeChip: {
    paddingHorizontal: scaleWidth(16),
    paddingVertical: scaleWidth(9),
    borderRadius: scaleWidth(10),
    marginRight: scaleWidth(8),
    backgroundColor: appColors.white,
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
  },
  timeChipOn: {
    backgroundColor: appColors.maroon,
    borderColor: appColors.maroon,
  },
  timeText: { ...typography(500, 13, 'coffeeDark'), fontWeight: '500' },
  timeTextOn: { color: appColors.white },

  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  kpiCard: {
    width: '48.5%',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(14),
    padding: scaleWidth(13),
    marginBottom: scaleWidth(10),
    ...shadow,
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiLabel: {
    flex: 1,
    ...typography('regular', 12, 'gray'),
    marginRight: scaleWidth(6),
  },
  kpiBadge: {
    width: scaleWidth(28),
    height: scaleWidth(28),
    borderRadius: scaleWidth(28),
    backgroundColor: appColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiIcon: {
    width: scaleWidth(14),
    height: scaleWidth(14),
    tintColor: appColors.maroon,
  },
  kpiValue: {
    ...typography(700, 22, 'maroon'),
    fontWeight: '700',
    marginTop: scaleWidth(8),
  },

  tabs: {
    flexDirection: 'row',
    marginTop: scaleWidth(4),
    marginBottom: scaleWidth(14),
  },
  tabChip: {
    paddingHorizontal: scaleWidth(18),
    paddingVertical: scaleWidth(10),
    borderRadius: scaleWidth(12),
    marginRight: scaleWidth(8),
    backgroundColor: appColors.white,
    ...shadow,
  },
  tabChipActive: { backgroundColor: appColors.maroon },
  tabText: { ...typography(600, 13, 'coffeeDark'), fontWeight: '600' },
  tabTextActive: { color: appColors.white },

  businessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(12),
  },
  businessLeft: { flexDirection: 'row', alignItems: 'baseline' },
  businessLabel: {
    ...typography(700, 16, 'coffeeDark'),
    fontWeight: '700',
    marginRight: scaleWidth(10),
  },
  businessValue: { ...typography(700, 18, 'maroon'), fontWeight: '700' },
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
  actions: { flexDirection: 'row', alignItems: 'center' },
  moreBtn: { marginLeft: scaleWidth(8) },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    paddingHorizontal: scaleWidth(16),
    ...shadow,
  },
  divider: { height: 1, backgroundColor: '#F1EDEA' },

  empty: { alignItems: 'center', paddingVertical: scaleWidth(36) },
  emptyText: { ...typography('regular', 14, 'gray') },
});
