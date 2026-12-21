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
import { ExplorePlanLimitModal } from '../../components/ExplorePlanLimitModal';
import { usePlanLimit } from '../../hooks/usePlanLimit';
import { shareCsvInApp } from '../../utils/documents';
import {
  BUSINESS,
  BusinessRow,
  businessDetailRoute,
  extractBusinessPage,
  fetchMetrics,
} from './businessLists';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icProfile = require('../../assets/images/ic-profile.png');
const icPeople = require('../../assets/images/ic-people.png');
const icClock = require('../../assets/images/ic-clock.png');
const icCheck = require('../../assets/images/ic-user-check.png');
const icDownload = require('../../assets/images/ic-download.png');

// The web org dashboard has no visible time filter (always All Time) and
// shows 5 rows per tab; "View More" opens the full list.
const FILTER = 'all_time';
const DASHBOARD_LIMIT = 5;

export const OrgDashboard = () => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const profile = useAppSelector(userProfileSelector);
  // Web shows the Explore Plan "Search Limit Reached" modal on the dashboard.
  const plan = usePlanLimit();
  const firstName =
    profile?.name || profile?.email?.split('@')[0] || 'organization';
  const [tab, setTab] = useState<'broker' | 'agent'>('broker');

  // KPIs
  const metricsFetcher = useCallback(() => fetchMetrics('org', FILTER), []);
  const { data: rawMetrics } = useFetch(metricsFetcher, []);
  const kpis = useMemo(() => {
    const m = (rawMetrics as any)?.data ?? rawMetrics ?? {};
    return {
      brokers: m.totalBrokerCount ?? 0,
      agents: m.totalAgentCount ?? 0,
      pending: m.pendingRequests ?? 0,
      approved: m.acceptedRequests ?? 0,
    };
  }, [rawMetrics]);

  // Brokers / Agents list for the active tab (first 5, like the web).
  const kind = tab === 'broker' ? 'orgBroker' : 'orgAgent';
  const listFetcher = useCallback(
    () =>
      BUSINESS[kind]
        .list({ filter: FILTER, limit: DASHBOARD_LIMIT })
        .then(res => extractBusinessPage(res).items.slice(0, DASHBOARD_LIMIT)),
    [kind],
  );
  const { data: listData, loading: listLoading } = useFetch<any[]>(
    listFetcher,
    [kind],
  );
  const rows = listData ?? [];

  const onExport = () => {
    const cfg = BUSINESS[kind];
    shareCsvInApp(
      `organization-${tab}s.csv`,
      cfg.csvHeaders,
      rows.map((r: any, i: number) => cfg.csvRow(r, i)),
    ).catch(() => Alert.alert('Export failed', 'Could not generate the CSV.'));
  };

  const KPIS = [
    { label: 'Total Brokers', value: kpis.brokers, icon: icPeople },
    { label: 'Total Agents', value: kpis.agents, icon: icProfile },
    { label: 'Pending Request', value: kpis.pending, icon: icClock },
    { label: 'Approved Requests', value: kpis.approved, icon: icCheck },
  ];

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
        <Text style={styles.greetingSub}>
          Here's your organisation overview
        </Text>

        {/* KPI cards (2x2) */}
        <View style={styles.kpiGrid}>
          {KPIS.map(k => (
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
          {(['broker', 'agent'] as const).map(t => {
            const active = tab === t;
            return (
              <TouchableOpacity
                key={t}
                activeOpacity={0.85}
                onPress={() => setTab(t)}
                style={[styles.tabChip, active && styles.tabChipActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t === 'broker' ? 'Brokers' : 'Agents'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Section header + CSV / View More (web dashboard) */}
        <View style={styles.listHead}>
          <Text style={styles.listTitle}>
            {tab === 'broker' ? 'Brokers' : 'Agents'}
          </Text>
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.actionBtn}
              activeOpacity={0.85}
              onPress={onExport}
            >
              <Image source={icDownload} style={styles.actionIcon} />
              <Text style={styles.actionText}>CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, styles.moreBtn]}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate('BusinessList', { kind, filter: FILTER })
              }
            >
              <Text style={styles.actionText}>View More</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* List */}
        {listLoading && rows.length === 0 ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(30) }}
          />
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              No {tab === 'broker' ? 'brokers' : 'agents'} found.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            {rows.map((item: any, i: number) => {
              const target = businessDetailRoute(kind, item);
              return (
                <View key={item.id ?? i}>
                  {i > 0 ? <View style={styles.divider} /> : null}
                  <BusinessRow
                    kind={kind}
                    item={item}
                    index={i}
                    onPress={
                      target
                        ? () =>
                            (navigation.navigate as any)(
                              target.name,
                              target.params,
                            )
                        : undefined
                    }
                  />
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <ExplorePlanLimitModal
        screen="OrgDashboard"
        limitReached={plan.limitReached}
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
  greeting: { ...typography(700, 22, 'coffeeDark'), fontWeight: '700' },
  greetingSub: {
    ...typography('regular', 14, 'gray'),
    marginTop: scaleWidth(2),
    marginBottom: scaleWidth(18),
  },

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
    marginTop: scaleWidth(8),
    marginBottom: scaleWidth(14),
  },
  tabChip: {
    paddingHorizontal: scaleWidth(22),
    paddingVertical: scaleWidth(10),
    borderRadius: scaleWidth(12),
    marginRight: scaleWidth(10),
    backgroundColor: appColors.white,
    ...shadow,
  },
  tabChipActive: { backgroundColor: appColors.maroon },
  tabText: { ...typography(600, 14, 'coffeeDark'), fontWeight: '600' },
  tabTextActive: { color: appColors.white },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    paddingHorizontal: scaleWidth(16),
    ...shadow,
  },
  divider: { height: 1, backgroundColor: '#F1EDEA' },

  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(12),
  },
  listTitle: { ...typography(700, 16, 'coffeeDark'), fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center' },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(8),
  },
  moreBtn: { marginLeft: scaleWidth(8) },
  actionIcon: {
    width: scaleWidth(14),
    height: scaleWidth(14),
    tintColor: appColors.coffeeDark,
    marginRight: scaleWidth(6),
  },
  actionText: { ...typography(600, 12, 'coffeeDark'), fontWeight: '600' },

  empty: { alignItems: 'center', paddingVertical: scaleWidth(36) },
  emptyText: { ...typography('regular', 14, 'gray') },
});
