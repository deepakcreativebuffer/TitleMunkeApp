import React from 'react';
import { View, Text, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { appColors, typography, scaleWidth } from '../global';

/**
 * Profile + metrics block of the user detail screens, the three web headers:
 *  - 'agent'  common/AgentHeader (agent / broker searches pages): Role,
 *             Associated Broker (agents), Account Created, Last Activity,
 *             Search Count (totalSearches ?? searchCount), Business (only
 *             when the record carries a numeric revenue)
 *  - 'broker' user-detail-header (admin broker details): Associated
 *             Organization, Account Created, Last Activity, Search Count
 *  - 'org'    org-detail-header: Account Created, Last Activity, Search Count
 */
export type DetailHeaderVariant = 'agent' | 'broker' | 'org';

export const unwrapDetail = (raw: any): any =>
  raw && typeof raw === 'object' && raw.data && typeof raw.data === 'object'
    ? raw.data
    : raw ?? {};

// Web: format(date, "MMM dd, yyyy"), "--" when missing.
const fmt = (raw?: string | number | null) => {
  if (!raw) {
    return '--';
  }
  const d = new Date(raw);
  return isNaN(d.getTime())
    ? String(raw)
    : d.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });
};

// Web pill colours: ACTIVE green, DELETED red, anything else amber.
export const accountStatusMeta = (status?: string) => {
  const s = String(status ?? '').toUpperCase();
  if (s === 'ACTIVE') {
    return { bg: '#E9F3E9', color: '#1E8221' };
  }
  if (s === 'DELETED') {
    return { bg: 'rgba(193,52,52,0.15)', color: appColors.error };
  }
  return { bg: '#FFF3D9', color: '#A2781E' };
};

const dash = (v: unknown) =>
  v === null || v === undefined || String(v).trim() === '' ? '-' : String(v);

export const UserDetailHeader = ({
  detail,
  loading,
  variant,
  fallbackName,
}: {
  detail: any;
  loading: boolean;
  variant: DetailHeaderVariant;
  fallbackName?: string;
}) => {
  if (loading && (!detail || Object.keys(detail).length === 0)) {
    return <ActivityIndicator color={appColors.maroon} />;
  }
  const d = detail ?? {};
  const name = d.name || fallbackName || '';
  const status = String(d.status ?? '').toUpperCase();
  const st = accountStatusMeta(status);

  const cells: [string, string][] = [];
  if (variant === 'agent') {
    cells.push(['Role', dash(d.role)]);
    if (String(d.role ?? '').toLowerCase() === 'agent') {
      cells.push(['Associated Broker', dash(d.relationship?.brokerFirstName)]);
    }
  } else if (variant === 'broker') {
    cells.push([
      'Associated Organization',
      dash(d.relationship?.organisationFirstName),
    ]);
  }
  cells.push(
    ['Account Created', fmt(d.createdAt)],
    ['Last Activity', fmt(d.lastLogin)],
  );
  const count =
    variant === 'agent' ? d.totalSearches ?? d.searchCount : d.searchCount;
  cells.push([
    'Search Count',
    count === null || count === undefined ? '--' : String(count),
  ]);
  if (variant === 'agent' && typeof d.revenue === 'number') {
    cells.push(['Business', `$${d.revenue}`]);
  }

  return (
    <>
      <View style={styles.profileRow}>
        {d.signedUrl ? (
          <Image source={{ uri: d.signedUrl }} style={styles.avatarImg} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(name || '?').charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View style={styles.profileInfo}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          {d.email ? (
            <Text style={styles.email} numberOfLines={1}>
              {d.email}
            </Text>
          ) : null}
          {status ? (
            <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
              <View style={[styles.statusDot, { backgroundColor: st.color }]} />
              <Text style={[styles.statusText, { color: st.color }]}>
                {status}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.metaGrid}>
        {cells.map(([label, value]) => (
          <View key={label} style={styles.metaCell}>
            <Text style={styles.metaLabel}>{label}</Text>
            <Text style={styles.metaValue}>{value}</Text>
          </View>
        ))}
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  profileRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: scaleWidth(60),
    height: scaleWidth(60),
    borderRadius: scaleWidth(60),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: scaleWidth(60),
    height: scaleWidth(60),
    borderRadius: scaleWidth(60),
  },
  avatarText: { ...typography(700, 24, 'white'), fontWeight: '700' },
  profileInfo: { flex: 1, marginLeft: scaleWidth(14) },
  name: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },
  email: { ...typography('regular', 13, 'maroon'), marginTop: scaleWidth(2) },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: scaleWidth(20),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
    marginTop: scaleWidth(8),
  },
  statusDot: {
    width: scaleWidth(7),
    height: scaleWidth(7),
    borderRadius: scaleWidth(7),
    marginRight: scaleWidth(6),
  },
  statusText: { ...typography(600, 11, 'coffeeDark'), fontWeight: '600' },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: scaleWidth(18),
    borderTopWidth: 1,
    borderTopColor: '#F1EDEA',
    paddingTop: scaleWidth(16),
  },
  metaCell: {
    width: '50%',
    marginBottom: scaleWidth(16),
    paddingRight: scaleWidth(8),
  },
  metaLabel: { ...typography('regular', 12, 'gray') },
  metaValue: {
    ...typography(600, 15, 'coffeeDark'),
    fontWeight: '600',
    marginTop: scaleWidth(4),
  },
});
