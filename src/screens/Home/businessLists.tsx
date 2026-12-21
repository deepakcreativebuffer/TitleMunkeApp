import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { appColors, typography, scaleWidth } from '../../global';
import {
  listOrganisations,
  listBrokersForAdmin,
  listAgentsForAdmin,
  getOrgBrokersList,
  getOrgAgentsList,
  getAdminMetrics,
  getOrganisationMetrics,
} from '../../api/userAdmin.api';
import type { AppStackParamList } from '../../types';

// Dashboard "business" lists shared by the admin / organisation dashboards and
// the "View More" screen (web Admin/*-business*.jsx, Organisation/*-business*.jsx).

export type BusinessKind =
  | 'adminOrg'
  | 'adminBroker'
  | 'adminAgent'
  | 'orgBroker'
  | 'orgAgent';

export type DashboardFilter = 'all_time' | 'this_month' | 'this_week';

// Web sends the browser's IANA timezone with every dashboard call.
export const userTimezone = (): string | undefined => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

// Web dashboard-filter.js getDashboardFilterRange.
export const getDashboardFilterRange = (
  filter: string,
): { from: Date; to: Date } | null => {
  const now = new Date();
  if (filter === 'this_month') {
    return {
      from: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
      to: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
    };
  }
  if (filter === 'this_week') {
    const from = new Date(now);
    from.setDate(now.getDate() - now.getDay());
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(from.getDate() + 6);
    to.setHours(23, 59, 59, 999);
    return { from, to };
  }
  return null;
};

// Web filterRowsByDashboardPeriod: rows created inside the preset period.
export const filterRowsByDashboardPeriod = (rows: any[], filter: string) => {
  const range = getDashboardFilterRange(filter);
  if (!range) {
    return rows;
  }
  return rows.filter(row => {
    const t = row?.createdAt ? new Date(row.createdAt) : null;
    return !!t && !isNaN(t.getTime()) && t >= range.from && t <= range.to;
  });
};

// Rows + cursor out of a list response (organisations come back as
// { updatedOrganisations, nextToken }, the rest as { items, nextToken }).
export const extractBusinessPage = (
  res: any,
): { items: any[]; nextToken: string | null } => {
  const raw =
    res?.updatedOrganisations ??
    res?.items ??
    res?.data?.items ??
    res?.data ??
    (Array.isArray(res) ? res : []);
  const nextToken = res?.nextToken ?? res?.data?.nextToken ?? null;
  return { items: Array.isArray(raw) ? raw : [], nextToken };
};

export const fmtDateTime = (raw?: string | number): string => {
  if (!raw) {
    return '-';
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) {
    return String(raw);
  }
  return d.toLocaleString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const lastLogin = (r: any) => r?.last_login || r?.lastLogin;
const money = (v: unknown) => `$${v ?? 0}`;

export type ListParams = {
  filter: string;
  nextToken?: string | null;
  limit?: number;
  fromDatetime?: string;
  toDatetime?: string;
};

type Config = {
  scope: 'admin' | 'org';
  title: string;
  // Key of the revenue figure in the metrics response (web "Business" pill).
  revenueKey?: string;
  showStatus: boolean;
  showRevenue: boolean;
  list: (p: ListParams) => Promise<any>;
  csvHeaders: string[];
  csvRow: (r: any, i: number) => Array<string | number>;
  lines: (r: any) => string[];
};

const body = (p: ListParams, filterKey: string) => ({
  [filterKey]: p.filter,
  ...(userTimezone() ? { userTimezone: userTimezone() } : {}),
  ...(p.limit ? { limit: p.limit } : {}),
  ...(p.nextToken ? { nextToken: p.nextToken } : {}),
  ...(p.fromDatetime ? { fromDatetime: p.fromDatetime } : {}),
  ...(p.toDatetime ? { toDatetime: p.toDatetime } : {}),
});
const adminBody = (p: ListParams) => body(p, 'admin_dashboard_global_filter');
const orgBody = (p: ListParams) =>
  body(p, 'organisation_dashboard_global_filter');

export const BUSINESS: Record<BusinessKind, Config> = {
  adminOrg: {
    scope: 'admin',
    title: 'Organization Business',
    revenueKey: 'organisationRevenueResults',
    showStatus: true,
    showRevenue: true,
    list: p => listOrganisations(adminBody(p)),
    csvHeaders: [
      'Sr. No.',
      'Organization Name',
      'Status',
      'Strength',
      'Search Count',
      'Last Activity',
      'Business',
      'Account Created',
    ],
    csvRow: (r, i) => [
      i + 1,
      r.name ?? '',
      r.status || '-',
      r.totalActiveCount ?? '-',
      r.totalSearches ?? 0,
      fmtDateTime(r.lastLogin),
      money(r.revenue),
      fmtDateTime(r.createdAt),
    ],
    lines: r => [
      `${r.totalActiveCount ?? 0} strength · ${r.totalSearches ?? 0} searches`,
      `Last activity ${fmtDateTime(r.lastLogin)}`,
      `Created ${fmtDateTime(r.createdAt)}`,
    ],
  },
  adminBroker: {
    scope: 'admin',
    title: 'Broker Business',
    revenueKey: 'brokerRevenueResults',
    showStatus: true,
    showRevenue: true,
    list: p => listBrokersForAdmin(adminBody(p)),
    csvHeaders: [
      'Sr. No.',
      'Broker Name',
      'Organization Name',
      'Status',
      'Agents',
      'Search Count',
      'Last Activity',
      'Business',
      'Account Created',
    ],
    csvRow: (r, i) => [
      i + 1,
      r.name ?? '',
      r.underOrganisationInfo?.name || '-',
      r.status || '-',
      r.agentCount ?? 0,
      r.totalSearches ?? 0,
      fmtDateTime(lastLogin(r)),
      money(r.revenue),
      fmtDateTime(r.createdAt),
    ],
    lines: r => [
      `Organization: ${r.underOrganisationInfo?.name || '-'}`,
      `${r.agentCount ?? 0} agents · ${r.totalSearches ?? 0} searches`,
      `Last activity ${fmtDateTime(lastLogin(r))}`,
      `Created ${fmtDateTime(r.createdAt)}`,
    ],
  },
  adminAgent: {
    scope: 'admin',
    title: 'Agent Business',
    revenueKey: 'agentRevenueResults',
    showStatus: true,
    showRevenue: true,
    list: p => listAgentsForAdmin(adminBody(p)),
    csvHeaders: [
      'Sr. No.',
      'Name',
      'Broker Name',
      'Status',
      'Property Search',
      'Business',
    ],
    csvRow: (r, i) => [
      i + 1,
      r.name ?? '',
      r.underBrokerInfo?.name || '-',
      r.status || '-',
      r.totalSearches ?? 0,
      money(r.revenue),
    ],
    lines: r => [
      `Broker: ${r.underBrokerInfo?.name || '-'}`,
      `${r.totalSearches ?? 0} property searches`,
    ],
  },
  orgBroker: {
    scope: 'org',
    title: 'Broker Business',
    revenueKey: 'brokerRevenueResults',
    showStatus: false,
    showRevenue: false,
    list: p => getOrgBrokersList(orgBody(p)),
    csvHeaders: [
      'Sr. No.',
      'Broker Name',
      'Agents',
      'Search Count',
      'Last Activity',
      'Account Created',
    ],
    csvRow: (r, i) => [
      i + 1,
      r.name ?? '',
      r.agentCount ?? 0,
      r.totalSearches ?? 0,
      fmtDateTime(r.lastLogin),
      fmtDateTime(r.createdAt),
    ],
    lines: r => [
      `${r.agentCount ?? 0} agents · ${r.totalSearches ?? 0} searches`,
      `Last activity ${fmtDateTime(r.lastLogin)}`,
      `Created ${fmtDateTime(r.createdAt)}`,
    ],
  },
  orgAgent: {
    scope: 'org',
    title: 'Agent Business',
    revenueKey: 'agentRevenueResults',
    showStatus: false,
    showRevenue: false,
    list: p => getOrgAgentsList(orgBody(p)),
    csvHeaders: ['Sr. No.', 'Name', 'Property Search'],
    csvRow: (r, i) => [i + 1, r.name ?? '', r.totalSearches ?? 0],
    lines: r => [`${r.totalSearches ?? 0} property searches`],
  },
};

// Dashboard metrics (KPIs + revenue pills) for a scope and preset filter.
export const fetchMetrics = (scope: 'admin' | 'org', filter: string) =>
  scope === 'admin'
    ? getAdminMetrics(filter, userTimezone())
    : getOrganisationMetrics({
        organisation_dashboard_global_filter: filter,
        ...(userTimezone() ? { userTimezone: userTimezone() } : {}),
      });

// Where a row opens (same screens the dashboards already used; deleted users
// can't be opened, like the web's disabled eye button).
export const businessDetailRoute = (
  kind: BusinessKind,
  item: any,
):
  | { name: 'OrgDetails'; params: AppStackParamList['OrgDetails'] }
  | {
      name: 'AdminBrokerDetails';
      params: AppStackParamList['AdminBrokerDetails'];
    }
  | { name: 'AgentDetails'; params: AppStackParamList['AgentDetails'] }
  | { name: 'BrokerDetails'; params: AppStackParamList['BrokerDetails'] }
  | null => {
  const id = item?.id ?? item?.userId;
  if (!id || String(item?.status ?? '').toUpperCase() === 'DELETED') {
    return null;
  }
  const name = item?.name;
  switch (kind) {
    case 'adminOrg':
      return { name: 'OrgDetails', params: { orgId: id, name } };
    case 'adminBroker':
      return { name: 'AdminBrokerDetails', params: { brokerId: id, name } };
    case 'orgBroker':
      return { name: 'BrokerDetails', params: { brokerId: id, name } };
    default:
      return { name: 'AgentDetails', params: { agentId: id, name } };
  }
};

const statusMeta = (status?: string): { bg: string; color: string } => {
  const s = String(status ?? '').toUpperCase();
  if (s === 'ACTIVE') {
    return { bg: '#E9F3E9', color: '#1E8221' };
  }
  if (s === 'DELETED') {
    return { bg: 'rgba(193,52,52,0.12)', color: appColors.error };
  }
  return { bg: '#FFF3D9', color: '#A2781E' };
};

// One list row (web table row as a card line).
export const BusinessRow = ({
  kind,
  item,
  index,
  onPress,
}: {
  kind: BusinessKind;
  item: any;
  index: number;
  onPress?: () => void;
}) => {
  const cfg = BUSINESS[kind];
  const s = statusMeta(item?.status);
  const [first, ...rest] = cfg.lines(item);
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      disabled={!onPress}
      style={rowStyles.row}
      onPress={onPress}
    >
      <View style={rowStyles.avatar}>
        <Text style={rowStyles.avatarText}>
          {String(item?.name ?? '?')
            .charAt(0)
            .toUpperCase()}
        </Text>
      </View>
      <View style={rowStyles.body}>
        <Text style={rowStyles.name} numberOfLines={1}>
          {index + 1}. {item?.name ?? '—'}
        </Text>
        <Text style={rowStyles.meta} numberOfLines={1}>
          {first}
        </Text>
        {rest.map(l => (
          <Text key={l} style={rowStyles.meta} numberOfLines={1}>
            {l}
          </Text>
        ))}
      </View>
      {cfg.showStatus || cfg.showRevenue ? (
        <View style={rowStyles.right}>
          {cfg.showStatus ? (
            <View style={[rowStyles.pill, { backgroundColor: s.bg }]}>
              <Text style={[rowStyles.pillText, { color: s.color }]}>
                {String(item?.status ?? '').toUpperCase() || '—'}
              </Text>
            </View>
          ) : null}
          {cfg.showRevenue ? (
            <Text style={rowStyles.biz}>{money(item?.revenue)}</Text>
          ) : null}
        </View>
      ) : null}
    </TouchableOpacity>
  );
};

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: scaleWidth(14),
  },
  avatar: {
    width: scaleWidth(40),
    height: scaleWidth(40),
    borderRadius: scaleWidth(40),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  avatarText: { ...typography(700, 16, 'white'), fontWeight: '700' },
  body: { flex: 1, paddingRight: scaleWidth(8) },
  name: { ...typography(600, 15, 'coffeeDark'), fontWeight: '600' },
  meta: { ...typography('regular', 12, 'gray'), marginTop: scaleWidth(3) },
  right: { alignItems: 'flex-end' },
  pill: {
    borderRadius: scaleWidth(8),
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
  },
  pillText: {
    ...typography(700, 10, 'success'),
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  biz: {
    ...typography(600, 13, 'coffeeDark'),
    fontWeight: '600',
    marginTop: scaleWidth(5),
  },
});
