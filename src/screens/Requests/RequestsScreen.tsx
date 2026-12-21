import React, { useState, useCallback, useMemo } from 'react';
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
import { CurrentUserAvatar } from '../../components/CurrentUserAvatar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import { useDrawer } from '../../context/DrawerContext';
import { useAppSelector } from '../../store';
import { userProfileSelector, userRoleSelector } from '../../slices';
import { isOrgRole, isAdminRole } from '../../utils';
import { DemoRequestsScreen } from './DemoRequestsScreen';
import { useFetch } from '../../hooks';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  listRequestsByUserId,
  processJoinRequest,
  processLeaveRequest,
  withdrawRequest,
} from '../../api/userAdmin.api';
import { deleteBulkRequests, retryJoinRequest } from '../../api/requests.api';
import { notify } from '../../utils/notify';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icFile = require('../../assets/images/ic-file.png');
const icCheck = require('../../assets/images/ic-check-plain.png');
const icCircleX = require('../../assets/images/ic-circle-x.png');
const icTrash = require('../../assets/images/ic-trash.png');
// Retry = send the request again.
const icRetry = require('../../assets/images/ic-send.png');

// Tabs map to the API `requestType` param (same as the web).
const ALL_TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'myRequest', label: 'My Requests' },
] as const;

type RequestRow = {
  id: string;
  name: string;
  email: string;
  date: string;
  status: string;
  message: string;
  requestType: string;
  // Raw ids the Retry / Bulk Delete bodies need (web row data).
  userId?: string | number;
  userType?: string;
  brokerId?: string | number;
  organisationId?: string | number;
};

// Web shows the backend's `error` field first on these calls.
const reqError = (e: any, fallback: string): string =>
  e?.response?.data?.error ||
  e?.response?.data?.message ||
  e?.message ||
  fallback;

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

const statusMeta = (
  status?: string,
): { label: string; bg: string; color: string } => {
  const s = (status ?? '').toUpperCase();
  if (['ACCEPTED', 'APPROVED', 'SUCCESS', 'COMPLETED'].includes(s)) {
    return {
      label: s === 'ACCEPTED' ? 'Approved' : status ?? '',
      bg: 'rgba(30,135,75,0.13)',
      color: appColors.success,
    };
  }
  if (s === 'REJECTED') {
    return {
      label: 'Rejected',
      bg: 'rgba(193,52,52,0.13)',
      color: appColors.error,
    };
  }
  return {
    label: status ? status : 'Pending',
    bg: 'rgba(169,130,28,0.15)',
    color: appColors.warning,
  };
};

const mapRequests = (res: any, tab: string): RequestRow[] => {
  const items: any[] =
    res?.data ??
    res?.items ??
    res?.data?.items ??
    (Array.isArray(res) ? res : []);
  return items.map((it, i) => {
    const name =
      tab === 'myRequest'
        ? it.requestType === 'JOIN'
          ? it.toJoinName
          : it.requestType === 'LEAVE'
          ? it.toLeaveName
          : it.name
        : it.name;
    return {
      id: String(it.id ?? i),
      name: name ?? '—',
      email: it.email ?? it.phone ?? '',
      date: fmt(it.updatedAt ?? it.createdAt),
      status: it.status ?? 'PENDING',
      message: it.requestMessage ?? '',
      requestType: it.requestType ?? '',
      userId: it.userId,
      userType: it.userType,
      brokerId: it.brokerId,
      organisationId: it.organisationId,
    };
  });
};

// Admins see Demo Requests here instead of join/leave requests.
export const RequestsScreen = () => {
  const role = useAppSelector(userRoleSelector);
  return isAdminRole(role) ? <DemoRequestsScreen /> : <JoinRequests />;
};

const JoinRequests = () => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const role = useAppSelector(userRoleSelector);
  const isAgent = role === 'agent';
  const isOrg = isOrgRole(role);
  // Agents see only their own requests; orgs have no "My Requests" tab.
  const TABS = isAgent
    ? ALL_TABS.filter(t => t.key === 'myRequest')
    : isOrg
    ? ALL_TABS.filter(t => t.key !== 'myRequest')
    : ALL_TABS;
  const [tab, setTab] = useState<string>(isAgent ? 'myRequest' : 'pending');

  const fetcher = useCallback(() => listRequestsByUserId(tab), [tab]);
  const { data, loading, reload } = useFetch(fetcher, [tab]);
  const rows = useMemo(() => (data ? mapRequests(data, tab) : []), [data, tab]);

  const myUserId = useAppSelector(userProfileSelector)?.sub;

  // Approve / Reject / Withdraw / Retry with a confirmation modal.
  const [pending, setPending] = useState<{
    row: RequestRow;
    kind: 'approve' | 'reject' | 'cancel' | 'retry';
  } | null>(null);
  const [acting, setActing] = useState(false);

  // My Requests → bulk select + delete (web BulkDeleteButton).
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const isMine = tab === 'myRequest';
  // Web canBulkSelectRow: anything not DELETED.
  const selectable = useMemo(
    () =>
      isMine ? rows.filter(r => r.status.toUpperCase() !== 'DELETED') : [],
    [isMine, rows],
  );
  const toggleSelect = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  const allSelected =
    selectable.length > 0 && selectable.every(r => selected.has(r.id));
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(selectable.map(r => r.id)));
  const switchTab = (key: string) => {
    setSelected(new Set());
    setTab(key);
  };

  const runBulkDelete = useCallback(async () => {
    const payload = rows
      .filter(r => selected.has(r.id) && r.status.toUpperCase() !== 'DELETED')
      .map(r => ({
        userType: r.userType || role || 'agent',
        userId: Number(r.userId || myUserId),
        requestId: Number(r.id),
      }));
    if (!payload.length) {
      setBulkOpen(false);
      return;
    }
    setBulkDeleting(true);
    try {
      await deleteBulkRequests(payload);
      notify('Selected requests deleted successfully.');
      setSelected(new Set());
      setBulkOpen(false);
      reload();
    } catch (e) {
      notify(reqError(e, 'Failed to delete selected requests.'));
    } finally {
      setBulkDeleting(false);
    }
  }, [rows, selected, role, myUserId, reload]);

  const runAction = useCallback(async () => {
    if (!pending) {
      return;
    }
    const { row, kind } = pending;
    setActing(true);
    try {
      if (kind === 'cancel') {
        await withdrawRequest(row.id);
        notify('Request withdrawn successfully');
      } else if (kind === 'retry') {
        // Agent re-sends to its broker, broker to its organisation (web).
        await retryJoinRequest({
          requestId: row.id,
          userType: isAgent ? 'broker' : 'organisation',
          userId: (isAgent ? row.brokerId : row.organisationId) ?? '',
          message: row.message || undefined,
        });
        notify('Request retried successfully');
      } else {
        const action = kind === 'approve' ? 'accept' : 'reject';
        if (row.requestType === 'LEAVE') {
          await processLeaveRequest(row.id, action);
        } else {
          await processJoinRequest(row.id, action);
        }
        notify(
          action === 'accept'
            ? 'Request approved successfully'
            : 'Request rejected successfully',
        );
      }
      reload();
    } catch (e) {
      notify(
        reqError(
          e,
          kind === 'cancel'
            ? 'Something went wrong while withdrawing request.'
            : 'Something went wrong. Please try again.',
        ),
      );
    } finally {
      // Web closes the dialog on success and on error.
      setPending(null);
      setActing(false);
    }
  }, [pending, reload, isAgent]);

  // Same dialog copy as the web.
  const modalCopy = {
    approve: {
      title: 'Approve Request?',
      msg: 'Are you sure you want to approve this request?',
      label: 'Approve',
      danger: false,
    },
    reject: {
      title: 'Reject Request?',
      msg: 'Are you sure you want to reject this request? This action cannot be undone.',
      label: 'Reject',
      danger: true,
    },
    cancel: {
      title: 'Withdraw Request?',
      msg: 'Are you sure you want to withdraw this request? This action cannot be undone.',
      label: 'Withdraw',
      danger: true,
    },
    retry: {
      title: 'Retry Request?',
      msg: 'Are you sure you want to retry this request?',
      label: 'Retry',
      danger: false,
    },
  } as const;
  const copy = pending ? modalCopy[pending.kind] : null;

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
          <Text style={styles.headerTitle}>Requests</Text>
          <TouchableOpacity style={styles.iconBtnCircle} activeOpacity={0.8}>
            <CurrentUserAvatar
              size={scaleWidth(44)}
              fallbackIconStyle={styles.headerIcon}
            />
          </TouchableOpacity>
        </View>

        {/* Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          {TABS.map(t => {
            const active = tab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                activeOpacity={0.85}
                onPress={() => switchTab(t.key)}
                style={[styles.tabChip, active && styles.tabChipActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* My Requests → select all + Bulk Delete (web BulkDeleteButton) */}
        {isMine && !loading && selectable.length > 0 ? (
          <View style={styles.bulkBar}>
            <TouchableOpacity
              style={styles.selectAll}
              activeOpacity={0.8}
              onPress={toggleAll}
            >
              <View style={[styles.checkbox, allSelected && styles.checkboxOn]}>
                {allSelected ? (
                  <Image source={icCheck} style={styles.checkIcon} />
                ) : null}
              </View>
              <Text style={styles.selectAllText}>Select all</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.bulkBtn, selected.size === 0 && styles.bulkBtnOff]}
              activeOpacity={0.85}
              disabled={selected.size === 0}
              onPress={() => setBulkOpen(true)}
            >
              <Image source={icTrash} style={styles.bulkIcon} />
              <Text style={styles.bulkText}>
                Bulk Delete{selected.size > 0 ? ` (${selected.size})` : ''}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Request cards */}
        {loading ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{ marginTop: scaleWidth(40) }}
          />
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              No {tab === 'myRequest' ? '' : tab} requests found.
            </Text>
          </View>
        ) : (
          rows.map(item => {
            const st = statusMeta(item.status);
            const showApproveReject = tab === 'pending';
            const upper = item.status.toUpperCase();
            // Web: Withdraw on every My Requests row; Retry unless the
            // request was already accepted or rejected.
            const showCancel = isMine;
            const showRetry =
              isMine && !['ACCEPTED', 'REJECTED'].includes(upper);
            const canSelect = isMine && upper !== 'DELETED';
            const isChecked = selected.has(item.id);
            const hasActions = showApproveReject || showCancel;
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTop}>
                  {canSelect ? (
                    <TouchableOpacity
                      hitSlop={8}
                      activeOpacity={0.8}
                      onPress={() => toggleSelect(item.id)}
                      style={[
                        styles.checkbox,
                        styles.rowCheckbox,
                        isChecked && styles.checkboxOn,
                      ]}
                    >
                      {isChecked ? (
                        <Image source={icCheck} style={styles.checkIcon} />
                      ) : null}
                    </TouchableOpacity>
                  ) : null}
                  <View style={styles.fileWrap}>
                    <Image source={icFile} style={styles.fileIcon} />
                  </View>
                  <View style={styles.brokerCol}>
                    <Text style={styles.fieldLabel}>
                      {isMine
                        ? isAgent
                          ? 'BROKER NAME'
                          : 'ORGANIZATION NAME'
                        : 'NAME'}
                      {item.requestType
                        ? `  ·  ${item.requestType} REQUEST`
                        : ''}
                    </Text>
                    <Text style={styles.brokerName} numberOfLines={1}>
                      {item.name}
                    </Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: st.bg }]}>
                    <Text style={[styles.pillText, { color: st.color }]}>
                      {st.label}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardBottom}>
                  <View style={styles.col}>
                    <Text style={styles.fieldLabel}>EMAIL / PHONE</Text>
                    <Text style={styles.fieldValue} numberOfLines={1}>
                      {item.email || '—'}
                    </Text>
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.fieldLabel}>DATE</Text>
                    <Text style={styles.fieldValue}>{item.date || '—'}</Text>
                  </View>
                </View>

                {hasActions || item.message ? (
                  <View
                    style={hasActions ? styles.descActionRow : styles.msgWrap}
                  >
                    {item.message ? (
                      <View style={styles.descCol}>
                        <Text style={styles.fieldLabel}>DESCRIPTION</Text>
                        <Text
                          style={styles.msgText}
                          numberOfLines={hasActions ? 2 : undefined}
                        >
                          {item.message}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.descCol} />
                    )}

                    {showApproveReject ? (
                      <View style={styles.actionIcons}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={[styles.iconBtn, styles.iconBtnApprove]}
                          onPress={() =>
                            setPending({ row: item, kind: 'approve' })
                          }
                        >
                          <Image source={icCheck} style={styles.iconApprove} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={[styles.iconBtn, styles.iconBtnReject]}
                          onPress={() =>
                            setPending({ row: item, kind: 'reject' })
                          }
                        >
                          <Image source={icCircleX} style={styles.iconReject} />
                        </TouchableOpacity>
                      </View>
                    ) : showCancel ? (
                      <View style={styles.actionIcons}>
                        {showRetry ? (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            disabled={acting}
                            style={[styles.iconBtn, styles.iconBtnApprove]}
                            accessibilityLabel="Retry Request"
                            onPress={() =>
                              setPending({ row: item, kind: 'retry' })
                            }
                          >
                            <Image
                              source={icRetry}
                              style={styles.iconApprove}
                            />
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                          disabled={acting}
                          accessibilityLabel="Withdraw Request"
                          activeOpacity={0.8}
                          style={[styles.iconBtn, styles.iconBtnReject]}
                          onPress={() =>
                            setPending({ row: item, kind: 'cancel' })
                          }
                        >
                          <Image source={icTrash} style={styles.iconReject} />
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      <ConfirmModal
        visible={!!pending}
        title={copy?.title ?? ''}
        message={copy?.msg}
        confirmLabel={copy?.label}
        danger={copy?.danger}
        loading={acting}
        onConfirm={runAction}
        onCancel={() => (acting ? null : setPending(null))}
      />
      <ConfirmModal
        visible={bulkOpen}
        title="Delete Selected Items?"
        message="Are you sure you want to delete the selected items? This action cannot be undone."
        confirmLabel="Delete"
        danger
        loading={bulkDeleting}
        onConfirm={runBulkDelete}
        onCancel={() => (bulkDeleting ? null : setBulkOpen(false))}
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

  tabs: {
    paddingVertical: scaleWidth(2),
    marginBottom: scaleWidth(16),
  },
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
  tabText: {
    ...typography(600, 13, 'coffeeDark'),
    fontWeight: '600',
  },
  tabTextActive: {
    color: appColors.white,
  },

  empty: { alignItems: 'center', marginTop: scaleWidth(50) },
  emptyText: { ...typography(500, 14, 'gray'), fontWeight: '500' },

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
  },
  fileWrap: {
    width: scaleWidth(40),
    height: scaleWidth(40),
    borderRadius: scaleWidth(12),
    backgroundColor: 'rgba(94,23,23,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  fileIcon: {
    width: scaleWidth(20),
    height: scaleWidth(20),
    tintColor: appColors.maroon,
  },
  brokerCol: {
    flex: 1,
    marginRight: scaleWidth(8),
  },
  brokerName: {
    ...typography(700, 16, 'coffeeDark'),
    fontWeight: '700',
    marginTop: scaleWidth(2),
  },
  pill: {
    borderRadius: scaleWidth(8),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(5),
  },
  pillText: {
    ...typography(700, 11, 'success'),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  cardBottom: {
    flexDirection: 'row',
    marginTop: scaleWidth(16),
  },
  col: {
    flex: 1,
  },
  fieldLabel: {
    ...typography(500, 10, 'gray'),
    fontWeight: '500',
    letterSpacing: 0.8,
  },
  fieldValue: {
    ...typography(600, 14, 'coffeeDark'),
    fontWeight: '600',
    marginTop: scaleWidth(4),
  },
  msgWrap: {
    marginTop: scaleWidth(14),
    paddingTop: scaleWidth(12),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.07)',
  },
  msgText: {
    ...typography('regular', 13, 'coffeeDark'),
    marginTop: scaleWidth(4),
    lineHeight: scaleWidth(19),
  },
  descActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: scaleWidth(14),
    paddingTop: scaleWidth(14),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.07)',
  },
  descCol: {
    flex: 1,
    marginRight: scaleWidth(12),
  },
  actionIcons: {
    flexDirection: 'row',
  },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(14),
  },
  selectAll: { flexDirection: 'row', alignItems: 'center' },
  selectAllText: {
    ...typography(600, 13, 'coffeeDark'),
    fontWeight: '600',
    marginLeft: scaleWidth(8),
  },
  checkbox: {
    width: scaleWidth(22),
    height: scaleWidth(22),
    borderRadius: scaleWidth(6),
    borderWidth: 1.5,
    borderColor: appColors.inputBorder,
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCheckbox: { marginRight: scaleWidth(10) },
  checkboxOn: {
    backgroundColor: appColors.maroon,
    borderColor: appColors.maroon,
  },
  checkIcon: {
    width: scaleWidth(13),
    height: scaleWidth(13),
    tintColor: appColors.white,
  },
  bulkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(9),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.error,
  },
  bulkBtnOff: { opacity: 0.45 },
  bulkIcon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.white,
    marginRight: scaleWidth(6),
  },
  bulkText: { ...typography(600, 13, 'white'), fontWeight: '600' },
  iconBtn: {
    width: scaleWidth(42),
    height: scaleWidth(42),
    borderRadius: scaleWidth(11),
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: scaleWidth(10),
  },
  iconBtnApprove: {
    backgroundColor: 'rgba(94,23,23,0.08)',
  },
  iconBtnReject: {
    backgroundColor: 'rgba(193,52,52,0.10)',
  },
  iconApprove: {
    width: scaleWidth(19),
    height: scaleWidth(19),
    tintColor: appColors.maroon,
  },
  iconReject: {
    width: scaleWidth(20),
    height: scaleWidth(20),
    tintColor: appColors.error,
  },
});
