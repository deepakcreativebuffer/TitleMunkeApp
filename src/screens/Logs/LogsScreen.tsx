import React, { useState, useCallback, useEffect, useRef } from 'react';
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
import { CurrentUserAvatar } from '../../components/CurrentUserAvatar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import { useDrawer } from '../../context/DrawerContext';
import { useAppSelector } from '../../store';
import { userProfileSelector, userRoleSelector } from '../../slices';
import { formatLogDetail, isOrgRole, isAdminRole } from '../../utils';
import { errorMessage } from '../../utils/notify';
import {
  getAuditLogsForBroker,
  listAuditLogsByUserId,
  listAuditLogsOrg,
  listAuditLogsAdmin,
} from '../../api/userAdmin.api';
import {
  GOVERNANCE_ACTIONS,
  GOVERNANCE_ENVIRONMENTS,
  GOVERNANCE_MODULES,
  GovernanceLog,
  listGovernanceLogs,
} from '../../api/adminLlm.api';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icLogin = require('../../assets/images/ic-login.png');
const icLogout = require('../../assets/images/ic-logout.png');
const icSearch = require('../../assets/images/ic-search.png');
const icChevron = require('../../assets/images/ic-chevron.png');

// Broker: own logs / their agents' logs (web Broker/audit-logs.jsx).
const BROKER_TABS = [
  { key: 'brokers', label: 'Brokers' },
  { key: 'agents', label: 'Agents' },
];
// Organisation + admin: the `logType` / `userType` query param.
const ORG_TABS = [
  { key: 'organisation', label: 'Organization' },
  { key: 'broker', label: 'Brokers' },
  { key: 'agent', label: 'Agents' },
];
// Admin only (web Admin/audit-logs.jsx 4th tab).
const GOV_TAB = { key: 'ai_governance', label: 'AI Governance' };

// Web audit-logs.jsx: 10 / 20 / 50 rows per page (default 10).
const GOV_PAGE_SIZES = ['10', '20', '50'];
const ORG_PAGE_SIZE = 10;

type LogType = 'login' | 'logout' | 'search';
type LogRow = {
  id: string;
  type: LogType;
  detail: string;
  email?: string;
  when: string;
};

const fmt = (raw?: string | number): string => {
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

const inferType = (detail: string): LogType => {
  const d = detail.toLowerCase();
  if (d.includes('logged in') || d.includes('log in') || d.includes('login')) {
    return 'login';
  }
  if (d.includes('logged out') || d.includes('logout')) {
    return 'logout';
  }
  return 'search';
};

const pageFrom = (res: any): { items: any[]; nextToken: string | null } => ({
  items:
    res?.items ??
    res?.data?.items ??
    res?.data ??
    (Array.isArray(res) ? res : []),
  nextToken: res?.nextToken ?? res?.data?.nextToken ?? null,
});

const mapLog = (it: any, i: number): LogRow => {
  const detail = formatLogDetail(it.detail ?? it.message ?? '');
  return {
    id: String(it.id ?? i),
    type: inferType(detail),
    detail,
    email: it.email || undefined,
    when: fmt(it.createdAt ?? it.updatedAt),
  };
};

const TYPE_STYLE: Record<LogType, { icon: number; tint: string; bg: string }> =
  {
    login: {
      icon: icLogin,
      tint: appColors.success,
      bg: 'rgba(30,135,75,0.12)',
    },
    logout: {
      icon: icLogout,
      tint: appColors.error,
      bg: 'rgba(193,52,52,0.12)',
    },
    search: {
      icon: icSearch,
      tint: appColors.coffeeLight,
      bg: 'rgba(152,117,85,0.13)',
    },
  };

// Web ACTION_BADGE_STYLES.
const ACTION_COLORS: Record<string, { bg: string; fg: string }> = {
  Added: { bg: '#ECFDF5', fg: '#047857' },
  Updated: { bg: '#FFFBEB', fg: '#92400E' },
  Reset: { bg: '#EFF6FF', fg: '#1D4ED8' },
  Deleted: { bg: '#FFF1F2', fg: '#BE123C' },
  Fallback: { bg: '#FFF7ED', fg: '#C2410C' },
  Blocked: { bg: '#FEF2F2', fg: '#B91C1C' },
};

// Horizontal filter chips (one row per web Select).
const Chips = ({
  options,
  value,
  onChange,
}: {
  options: { key: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={styles.chipRow}
  >
    {options.map(o => {
      const active = o.key === value;
      return (
        <TouchableOpacity
          key={o.key}
          activeOpacity={0.85}
          onPress={() => {
            onChange(o.key);
          }}
          style={[styles.chip, active && styles.chipActive]}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>
            {o.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
);

export const LogsScreen = () => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const profile = useAppSelector(userProfileSelector);
  const role = useAppSelector(userRoleSelector);
  const isAgentRole = role === 'agent';
  const isOrg = isOrgRole(role);
  const isAdmin = isAdminRole(role);
  const orgStyleTabs = isOrg || isAdmin;
  const userId = profile?.sub as string | undefined;

  const visibleTabs = isAdmin
    ? [...ORG_TABS, GOV_TAB]
    : isOrg
    ? ORG_TABS
    : BROKER_TABS;
  const [tab, setTab] = useState<string>(
    orgStyleTabs ? 'organisation' : 'brokers',
  );
  const isGov = tab === GOV_TAB.key;
  // Admin + org lists are cursor-paged (web Load More); broker/agent aren't.
  const paged = orgStyleTabs && !isGov;

  /* --------------------------- standard logs --------------------------- */
  const [rows, setRows] = useState<LogRow[]>([]);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);

  const fetchPage = useCallback(
    (token: string | null) => {
      if (!userId) {
        return Promise.resolve(pageFrom(null));
      }
      const p = isAdmin
        ? listAuditLogsAdmin(tab, token ?? undefined)
        : isOrg
        ? listAuditLogsOrg(tab, userId, token, ORG_PAGE_SIZE)
        : isAgentRole
        ? listAuditLogsByUserId(userId)
        : getAuditLogsForBroker(userId, tab === 'agents');
      return p.then(pageFrom);
    },
    [userId, isAdmin, isOrg, isAgentRole, tab],
  );

  useEffect(() => {
    if (isGov) {
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    setRows([]);
    setNextToken(null);
    fetchPage(null)
      .then(({ items, nextToken: nt }) => {
        if (id === reqId.current) {
          setRows(items.map(mapLog));
          setNextToken(paged ? nt : null);
        }
      })
      .catch(e => {
        if (id === reqId.current) {
          setError(errorMessage(e, 'Failed to load audit logs.'));
        }
      })
      .finally(() => id === reqId.current && setLoading(false));
  }, [fetchPage, isGov, paged]);

  const loadMore = async () => {
    if (!nextToken || loadingMore) {
      return;
    }
    const id = reqId.current;
    setLoadingMore(true);
    try {
      const { items, nextToken: nt } = await fetchPage(nextToken);
      if (id !== reqId.current) {
        return;
      }
      setRows(prev => {
        const seen = new Set(prev.map(r => r.id));
        const add = items
          .map((it, i) => mapLog(it, prev.length + i))
          .filter(r => !seen.has(r.id));
        return [...prev, ...add];
      });
      setNextToken(nt);
    } catch (e) {
      setError(errorMessage(e, 'Failed to load more logs.'));
    } finally {
      setLoadingMore(false);
    }
  };

  /* ------------------------- AI Governance logs ------------------------- */
  const [govSearch, setGovSearch] = useState('');
  const [govQuery, setGovQuery] = useState('');
  const [govModule, setGovModule] = useState('ALL');
  const [govAction, setGovAction] = useState('ALL');
  const [govEnv, setGovEnv] = useState('all');
  const [govPage, setGovPage] = useState(1);
  const [govPageSize, setGovPageSize] = useState(10);
  const [gov, setGov] = useState<{
    items: GovernanceLog[];
    totalCount: number;
    totalPages: number;
  }>({ items: [], totalCount: 0, totalPages: 1 });
  const [govLoading, setGovLoading] = useState(false);
  const [govError, setGovError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setGovQuery(govSearch.trim());
      setGovPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [govSearch]);

  useEffect(() => {
    if (!isGov) {
      return;
    }
    let alive = true;
    setGovLoading(true);
    setGovError(null);
    listGovernanceLogs({
      page: govPage,
      limit: govPageSize,
      action: govAction,
      module: govModule,
      environment: govEnv,
      search: govQuery,
    })
      .then(res => alive && setGov(res))
      .catch(
        e =>
          alive &&
          setGovError(errorMessage(e, 'Failed to load AI governance logs.')),
      )
      .finally(() => alive && setGovLoading(false));
    return () => {
      alive = false;
    };
  }, [isGov, govPage, govPageSize, govAction, govModule, govEnv, govQuery]);

  const govFiltered =
    govModule !== 'ALL' ||
    govAction !== 'ALL' ||
    govEnv !== 'all' ||
    govSearch.trim() !== '';
  const clearGov = () => {
    setGovSearch('');
    setGovQuery('');
    setGovModule('ALL');
    setGovAction('ALL');
    setGovEnv('all');
    setGovPage(1);
  };

  /* -------------------------------- render ------------------------------- */
  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
        translucent={false}
      />
      <ScrollView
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
          <Text style={styles.headerTitle}>Audit Logs</Text>
          <TouchableOpacity style={styles.iconBtnCircle} activeOpacity={0.8}>
            <CurrentUserAvatar
              size={scaleWidth(44)}
              fallbackIconStyle={styles.headerIcon}
            />
          </TouchableOpacity>
        </View>

        {/* Tabs (agents see just their own logs, so no tabs) */}
        {isAgentRole ? null : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabs}
          >
            {visibleTabs.map(t => {
              const active = tab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  activeOpacity={0.85}
                  onPress={() => setTab(t.key)}
                  style={[styles.tabChip, active && styles.tabChipActive]}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {isGov ? (
          <>
            {/* Filters (web: search, Module, Action, Environment, Clear) */}
            <View style={styles.searchBox}>
              <Image source={icSearch} style={styles.searchIcon} />
              <TextInput
                value={govSearch}
                onChangeText={setGovSearch}
                placeholder="Search resource, details, region or email"
                placeholderTextColor={appColors.gray}
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {govSearch ? (
                <TouchableOpacity onPress={() => setGovSearch('')} hitSlop={10}>
                  <Text style={styles.clearX}>✕</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Chips
              value={govModule}
              onChange={v => {
                setGovModule(v);
                setGovPage(1);
              }}
              options={[
                { key: 'ALL', label: 'All Modules' },
                ...GOVERNANCE_MODULES.map(m => ({ key: m, label: m })),
              ]}
            />
            <Chips
              value={govAction}
              onChange={v => {
                setGovAction(v);
                setGovPage(1);
              }}
              options={[
                { key: 'ALL', label: 'All Actions' },
                ...GOVERNANCE_ACTIONS.map(a => ({ key: a, label: a })),
              ]}
            />
            <Chips
              value={govEnv}
              onChange={v => {
                setGovEnv(v);
                setGovPage(1);
              }}
              options={GOVERNANCE_ENVIRONMENTS.map(e => ({
                key: e,
                label: e === 'all' ? 'All Environments' : e,
              }))}
            />
            {govFiltered ? (
              <TouchableOpacity onPress={clearGov} style={styles.clearBtn}>
                <Text style={styles.clearText}>Clear filters</Text>
              </TouchableOpacity>
            ) : null}

            {govLoading ? (
              <ActivityIndicator
                color={appColors.maroon}
                style={styles.loader}
              />
            ) : govError ? (
              <View style={styles.empty}>
                <Text style={styles.errorText}>{govError}</Text>
              </View>
            ) : gov.items.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>No Records found.</Text>
              </View>
            ) : (
              gov.items.map((g, i) => {
                const c = ACTION_COLORS[g.actionType ?? ''] ?? {
                  bg: '#F3F4F6',
                  fg: '#374151',
                };
                const meta = g.metadata;
                const reason = meta?.reasonCategory
                  ? String(meta.reasonCategory).replace(/_/g, ' ')
                  : '';
                const isSystem =
                  String(g.email || '').toLowerCase() === 'system';
                return (
                  <View key={String(g.id ?? i)} style={styles.govCard}>
                    <View style={styles.govTop}>
                      <Text style={styles.srNo}>
                        #{(govPage - 1) * govPageSize + i + 1}
                      </Text>
                      <View style={[styles.badge, { backgroundColor: c.bg }]}>
                        <Text style={[styles.badgeText, { color: c.fg }]}>
                          {g.actionType || 'Updated'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.govModule}>
                      {(g.module || 'AI Governance').toUpperCase()}
                    </Text>
                    <Text style={styles.govResource}>
                      {g.resource || 'Configuration'}
                    </Text>
                    <Text style={styles.govSummary}>{g.summary || '—'}</Text>
                    {meta ? (
                      <View style={styles.metaRow}>
                        {reason ? (
                          <View style={[styles.tag, styles.tagReason]}>
                            <Text
                              style={[styles.tagText, styles.tagReasonText]}
                            >
                              {reason.toUpperCase()}
                            </Text>
                          </View>
                        ) : null}
                        {meta.searchId ? (
                          <View style={styles.tag}>
                            <Text style={styles.tagText}>
                              Search: {String(meta.searchId)}
                            </Text>
                          </View>
                        ) : null}
                        {meta.errorSummary ? (
                          <Text style={styles.metaError} numberOfLines={2}>
                            {String(meta.errorSummary)}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                    <View style={styles.govFoot}>
                      <View style={styles.govFootLeft}>
                        <Text style={styles.govRegion}>
                          {g.region || 'All Regions'}
                        </Text>
                        {g.environment ? (
                          <View style={styles.tag}>
                            <Text style={styles.tagText}>{g.environment}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.rowTime}>{fmt(g.createdAt)}</Text>
                    </View>
                    {isSystem ? (
                      <View style={[styles.tag, styles.systemTag]}>
                        <Text style={styles.tagText}>System</Text>
                      </View>
                    ) : (
                      <Text style={styles.govEmail}>{g.email || '—'}</Text>
                    )}
                  </View>
                );
              })
            )}

            {!govLoading && !govError && gov.totalCount > 0 ? (
              <Chips
                value={String(govPageSize)}
                onChange={v => {
                  setGovPageSize(Number(v));
                  setGovPage(1);
                }}
                options={GOV_PAGE_SIZES.map(n => ({
                  key: n,
                  label: `${n} / page`,
                }))}
              />
            ) : null}
            {!govLoading && !govError && gov.totalCount > 0 ? (
              <View style={styles.pager}>
                <TouchableOpacity
                  style={[styles.pageBtn, govPage <= 1 && styles.pageBtnOff]}
                  disabled={govPage <= 1}
                  onPress={() => setGovPage(p => Math.max(1, p - 1))}
                >
                  <Image
                    source={icChevron}
                    style={[styles.pageIcon, styles.flip]}
                  />
                </TouchableOpacity>
                <Text style={styles.pageText}>
                  Page {govPage} of {gov.totalPages} ({gov.totalCount} records)
                </Text>
                <TouchableOpacity
                  style={[
                    styles.pageBtn,
                    govPage >= gov.totalPages && styles.pageBtnOff,
                  ]}
                  disabled={govPage >= gov.totalPages}
                  onPress={() => setGovPage(p => p + 1)}
                >
                  <Image source={icChevron} style={styles.pageIcon} />
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        ) : loading ? (
          <ActivityIndicator color={appColors.maroon} style={styles.loader} />
        ) : error && rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No Records found.</Text>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              {rows.map((item, i) => {
                const st = TYPE_STYLE[item.type];
                return (
                  <View key={item.id}>
                    {i > 0 ? <View style={styles.divider} /> : null}
                    <View style={styles.row}>
                      <View
                        style={[styles.iconWrap, { backgroundColor: st.bg }]}
                      >
                        <Image
                          source={st.icon}
                          style={[styles.rowIcon, { tintColor: st.tint }]}
                        />
                      </View>
                      <View style={styles.rowBody}>
                        <Text style={styles.rowTitle} numberOfLines={2}>
                          {item.detail}
                        </Text>
                        {item.email ? (
                          <Text style={styles.rowEmail} numberOfLines={1}>
                            {item.email}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={styles.rowTime}>{item.when}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
            {nextToken ? (
              <TouchableOpacity
                style={styles.moreBtn}
                activeOpacity={0.85}
                disabled={loadingMore}
                onPress={loadMore}
              >
                {loadingMore ? (
                  <ActivityIndicator color={appColors.maroon} />
                ) : (
                  <Text style={styles.moreText}>Load more</Text>
                )}
              </TouchableOpacity>
            ) : null}
          </>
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
  headerTitle: {
    ...typography(700, 18, 'coffeeDark'),
    fontWeight: '700',
  },

  tabs: { marginBottom: scaleWidth(16), flexGrow: 0 },
  tabChip: {
    paddingHorizontal: scaleWidth(16),
    paddingVertical: scaleWidth(9),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.white,
    borderWidth: 1.2,
    borderColor: appColors.inputBorder,
    marginRight: scaleWidth(10),
  },
  tabChipActive: {
    backgroundColor: appColors.maroon,
    borderColor: appColors.maroon,
  },
  tabText: { ...typography(600, 13, 'coffeeDark'), fontWeight: '600' },
  tabTextActive: { color: appColors.white },

  loader: { marginTop: scaleWidth(40) },
  empty: { alignItems: 'center', marginTop: scaleWidth(50) },
  emptyText: { ...typography(500, 14, 'gray'), fontWeight: '500' },
  errorText: { ...typography(500, 14, 'error'), textAlign: 'center' },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    paddingHorizontal: scaleWidth(14),
    ...shadow,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: scaleWidth(12),
  },
  iconWrap: {
    width: scaleWidth(38),
    height: scaleWidth(38),
    borderRadius: scaleWidth(11),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  rowIcon: { width: scaleWidth(19), height: scaleWidth(19) },
  rowBody: { flex: 1, marginRight: scaleWidth(8) },
  rowTitle: { ...typography(600, 14, 'coffeeDark'), fontWeight: '600' },
  rowEmail: {
    ...typography('regular', 12, 'coffeeLight'),
    marginTop: scaleWidth(2),
  },
  rowTime: { ...typography('regular', 12, 'gray'), textAlign: 'right' },
  divider: {
    height: 1,
    backgroundColor: 'rgba(61,32,20,0.07)',
    marginLeft: scaleWidth(50),
  },
  moreBtn: {
    alignSelf: 'center',
    marginTop: scaleWidth(14),
    paddingHorizontal: scaleWidth(24),
    height: scaleWidth(42),
    borderRadius: scaleWidth(12),
    borderWidth: 1.2,
    borderColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: scaleWidth(130),
  },
  moreText: { ...typography(600, 14, 'maroon'), fontWeight: '600' },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(12),
    borderWidth: 1.2,
    borderColor: appColors.inputBorder,
    paddingHorizontal: scaleWidth(12),
    height: scaleWidth(46),
    marginBottom: scaleWidth(10),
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
  clearX: { ...typography(600, 14, 'gray') },
  chipRow: { flexGrow: 0, marginBottom: scaleWidth(8) },
  chip: {
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(7),
    borderRadius: scaleWidth(20),
    backgroundColor: appColors.white,
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    marginRight: scaleWidth(8),
  },
  chipActive: {
    backgroundColor: 'rgba(94,23,23,0.1)',
    borderColor: appColors.maroon,
  },
  chipText: { ...typography(500, 12, 'coffeeLight') },
  chipTextActive: { color: appColors.maroon, fontWeight: '600' },
  clearBtn: { alignSelf: 'flex-start', marginBottom: scaleWidth(10) },
  clearText: { ...typography(600, 13, 'maroonLink'), fontWeight: '600' },

  govCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(14),
    marginTop: scaleWidth(10),
    ...shadow,
  },
  govTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: scaleWidth(8),
  },
  srNo: { ...typography(600, 12, 'gray'), fontWeight: '600' },
  badge: {
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(20),
  },
  badgeText: { ...typography(600, 12, 'coffeeDark'), fontWeight: '600' },
  govModule: {
    ...typography(600, 11, 'coffeeLight'),
    color: '#7C6055',
    letterSpacing: 0.5,
  },
  govResource: {
    ...typography(600, 14, 'coffeeDark'),
    fontWeight: '600',
    marginTop: scaleWidth(2),
  },
  govSummary: {
    ...typography('regular', 13, 'coffeeDark'),
    marginTop: scaleWidth(6),
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: scaleWidth(6),
  },
  tag: {
    paddingHorizontal: scaleWidth(6),
    paddingVertical: scaleWidth(2),
    borderRadius: scaleWidth(6),
    backgroundColor: '#F5F0EC',
    marginRight: scaleWidth(6),
    marginTop: scaleWidth(4),
    alignSelf: 'flex-start',
  },
  tagText: { ...typography(500, 11, 'coffeeLight'), color: '#7C6055' },
  tagReason: { backgroundColor: '#FFF7ED' },
  tagReasonText: { color: '#9A3412' },
  systemTag: { marginTop: scaleWidth(8) },
  metaError: {
    ...typography('regular', 11, 'gray'),
    width: '100%',
    marginTop: scaleWidth(4),
  },
  govFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: scaleWidth(10),
  },
  govFootLeft: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  govRegion: {
    ...typography(500, 12, 'coffeeDark'),
    marginRight: scaleWidth(6),
  },
  govEmail: {
    ...typography('regular', 12, 'coffeeLight'),
    marginTop: scaleWidth(8),
  },

  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: scaleWidth(14),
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
  pageText: {
    ...typography(600, 12, 'coffeeDark'),
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
});
