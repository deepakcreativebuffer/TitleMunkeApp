import React, {
  useCallback,
  useMemo,
  useState,
  useEffect,
  useRef,
} from 'react';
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
  Linking,
} from 'react-native';
import { CurrentUserAvatar } from '../../components/CurrentUserAvatar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { appColors, typography, scaleWidth } from '../../global';
import { AppStackParamList } from '../../types';
import { useDrawer } from '../../context/DrawerContext';
import { usePaginatedFetch } from '../../hooks';
import { usePlanLimit } from '../../hooks/usePlanLimit';
import { notify } from '../../utils/notify';
import { ENV } from '../../config/env';
import { shareCsvInApp } from '../../utils/documents';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  BulkUploadSheet,
  useBulkUpload,
} from '../../components/BulkUploadSheet';
import { RestoreButton } from '../../components/RestoreButton';
import {
  isDeletedStatus,
  useDeleteRestoreUser,
} from '../../hooks/useDeleteRestoreUser';
import { useAppSelector } from '../../store';
import { userProfileSelector } from '../../slices';
import {
  getOrgBrokersList,
  getOrgAgentsList,
  reinviteUser,
  userBulkDelete,
} from '../../api/userAdmin.api';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icChevron = require('../../assets/images/ic-chevron.png');
const icCheckPlain = require('../../assets/images/ic-check-plain.png');
const icDownload = require('../../assets/images/ic-download.png');
const icUpload = require('../../assets/images/ic-upload.png');
const icTrash = require('../../assets/images/ic-trash.png');
const icEdit = require('../../assets/images/ic-edit.png');
const icMail = require('../../assets/images/ic-mail.png');

const STATUS_OPTIONS = [
  { label: 'All Status', value: 'ALL' },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Unconfirmed', value: 'UNCONFIRMED' },
  { label: 'Deleted', value: 'DELETED' },
];

const statusMeta = (
  status: string,
): { label: string; bg: string; color: string } => {
  const s = String(status ?? '').toUpperCase();
  if (s === 'ACTIVE') {
    return {
      label: 'Active',
      bg: 'rgba(30,135,75,0.12)',
      color: appColors.success,
    };
  }
  if (s === 'DELETED') {
    return {
      label: 'Deleted',
      bg: 'rgba(193,52,52,0.12)',
      color: appColors.error,
    };
  }
  if (s === 'UNCONFIRMED') {
    return {
      label: 'Unconfirmed',
      bg: 'rgba(169,130,28,0.15)',
      color: appColors.warning,
    };
  }
  return {
    label: s || '—',
    bg: 'rgba(120,120,120,0.14)',
    color: appColors.gray,
  };
};

const listFrom = (res: any): any[] =>
  Array.isArray(res) ? res : res?.items ?? res?.data?.items ?? res?.data ?? [];

// One /list-*-for-org page ({items, nextToken}).
const orgPage = (res: any) => ({
  items: listFrom(res),
  nextToken: res?.nextToken ?? res?.data?.nextToken ?? null,
});

const mapUsers = (list: any[]) =>
  list.map((u, i) => ({
    id: String(u.id ?? u.userId ?? i),
    name: u.name ?? '—',
    email: u.email ?? '—',
    status: String(u.status ?? '').toUpperCase(),
    teamStrength: u.teamStrength ?? u.agentCount ?? 0,
    searches: u.totalSearches ?? 0,
    searchLimit: u.searchLimit ? String(u.searchLimit) : '',
    brokerId: u.brokerId,
  }));

export const OrgUsersScreen = () => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [tab, setTab] = useState<'broker' | 'agent'>('broker');
  const isBroker = tab === 'broker';
  const orgId = useAppSelector(userProfileSelector)?.sub;

  // Web Organisation/users.jsx: 10 per page with "Load More" (nextToken).
  const brokersList = usePaginatedFetch(
    token =>
      getOrgBrokersList({ limit: 10, ...(token ? { nextToken: token } : {}) }),
    orgPage,
    [],
  );
  const agentsList = usePaginatedFetch(
    token =>
      getOrgAgentsList({ limit: 10, ...(token ? { nextToken: token } : {}) }),
    orgPage,
    [],
  );
  const reloadBrokers = brokersList.reload;
  const reloadAgents = agentsList.reload;
  const list = isBroker ? brokersList : agentsList;

  const allRows = useMemo(() => mapUsers(list.items), [list.items]);
  const loading = list.loading;
  const reload = list.reload;

  // Web: an Explore Plan organisation sees "Upgrade your plan" instead of
  // the users tools and list (both tabs).
  const { isExplorePlan } = usePlanLimit();

  // Reinvite (unconfirmed agents only), same confirm text as the web.
  const [pendingReinvite, setPendingReinvite] = useState<{
    email: string;
    name: string;
  } | null>(null);
  const [reinviting, setReinviting] = useState(false);
  const confirmReinvite = useCallback(async () => {
    if (!pendingReinvite) {
      return;
    }
    setReinviting(true);
    try {
      await reinviteUser({ email: pendingReinvite.email });
      setPendingReinvite(null);
      notify('Reinvitation sent successfully');
      reloadAgents();
    } catch (e: any) {
      notify(
        e?.response?.data?.message ||
          e?.message ||
          'Failed to send reinvitation',
      );
    } finally {
      setReinviting(false);
    }
  }, [pendingReinvite, reloadAgents]);

  // Row delete / restore + bulk upload (web Organisation/users.jsx).
  const rowActions = useDeleteRestoreUser(reload);
  const brokerUpload = useBulkUpload({
    kind: 'broker',
    onUploaded: reloadBrokers,
  });
  // Agents: the org picks which broker they join inside the sheet.
  const agentUpload = useBulkUpload({
    kind: 'agent',
    onUploaded: reloadAgents,
  });

  // Status filter (client-side).
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [statusOpen, setStatusOpen] = useState(false);
  const rows = useMemo(
    () =>
      statusFilter === 'ALL'
        ? allRows
        : allRows.filter(r => r.status === statusFilter),
    [allRows, statusFilter],
  );
  const statusLabel =
    STATUS_OPTIONS.find(o => o.value === statusFilter)?.label ?? 'All Status';

  // Selection / bulk delete.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Reset selection when switching tabs.
  useEffect(() => setSelected(new Set()), [tab]);

  // Refresh when returning from add/edit.
  const firstFocus = useRef(true);
  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reload();
    });
    return unsub;
  }, [navigation, reload]);

  const toggle = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete?.length) {
      return;
    }
    setDeleting(true);
    try {
      await userBulkDelete(
        pendingDelete.map(id => ({ userType: tab, userId: id })),
      );
      setPendingDelete(null);
      setSelected(new Set());
      reload();
    } catch {
      // keep modal open
    } finally {
      setDeleting(false);
    }
  }, [pendingDelete, tab, reload]);

  const onExport = useCallback(() => {
    const headers = isBroker
      ? ['Sr. No.', 'Name', 'Email', 'Team Strength', 'Status']
      : ['Sr. No.', 'Name', 'Email', 'Property Searches', 'Status'];
    const data = rows.map((r, i) => [
      i + 1,
      r.name,
      r.email,
      isBroker ? r.teamStrength : r.searches,
      r.status,
    ]);
    shareCsvInApp(
      `${tab}s-${statusFilter.toLowerCase()}.csv`,
      headers,
      data,
    ).catch(() => Alert.alert('Export failed', 'Could not generate the CSV.'));
  }, [rows, isBroker, tab, statusFilter]);

  const onUploadTemplate = () =>
    isBroker ? brokerUpload.openSheet() : agentUpload.openSheet();

  // Deleted rows can't be bulk-selected (web canBulkSelectRow).
  const askBulkDelete = () => {
    const deleted = new Set(
      allRows.filter(r => isDeletedStatus(r.status)).map(r => r.id),
    );
    const ids = Array.from(selected).filter(id => !deleted.has(id));
    if (ids.length) {
      setPendingDelete(ids);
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
          { paddingBottom: insets.bottom + scaleWidth(24) },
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
          <Text style={styles.headerTitle}>Users</Text>
          <TouchableOpacity style={styles.iconBtnCircle} activeOpacity={0.8}>
            <CurrentUserAvatar
              size={scaleWidth(44)}
              fallbackIconStyle={styles.headerIcon}
            />
          </TouchableOpacity>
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

        {/* Title + status filter */}
        <View style={styles.titleRow}>
          <Text style={styles.title}>
            {isBroker ? 'All Brokers' : 'All Agents'}
          </Text>
          <View style={styles.statusWrap}>
            <TouchableOpacity
              style={styles.statusChip}
              activeOpacity={0.8}
              onPress={() => setStatusOpen(o => !o)}
            >
              <Text style={styles.statusChipText}>{statusLabel}</Text>
              <Image
                source={icChevron}
                style={[
                  styles.chipChevron,
                  statusOpen && { transform: [{ rotate: '-90deg' }] },
                ]}
              />
            </TouchableOpacity>
            {statusOpen ? (
              <View style={styles.statusDropdown}>
                {STATUS_OPTIONS.map(opt => {
                  const active = statusFilter === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      activeOpacity={0.7}
                      style={styles.statusOption}
                      onPress={() => {
                        setStatusFilter(opt.value);
                        setStatusOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.statusOptionText,
                          active && styles.statusOptionTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {active ? (
                        <Image
                          source={icCheckPlain}
                          style={styles.statusCheck}
                        />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        </View>

        {isExplorePlan ? (
          <View style={styles.upgradeBox}>
            <Text style={styles.upgradeText}>
              Upgrade your plan to access this feature.
            </Text>
            <TouchableOpacity onPress={() => Linking.openURL(ENV.websiteUrl)}>
              <Text style={styles.upgradeLink}>
                View plans on titlemunke.com
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Add */}
            <TouchableOpacity
              activeOpacity={0.9}
              style={styles.addBtn}
              onPress={() => navigation.navigate('AddOrgUser', { kind: tab })}
            >
              <Text style={styles.addPlus}>+</Text>
              <Text style={styles.addText}>
                Add {isBroker ? 'Broker' : 'Agent'}
              </Text>
            </TouchableOpacity>

            {/* Secondary actions */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.toolbar}
            >
              <TouchableOpacity
                style={styles.toolChip}
                activeOpacity={0.8}
                onPress={onUploadTemplate}
              >
                <Image source={icUpload} style={styles.toolIcon} />
                <Text style={styles.toolText}>Upload Template</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.toolChip}
                activeOpacity={0.8}
                onPress={onExport}
              >
                <Image source={icDownload} style={styles.toolIcon} />
                <Text style={styles.toolText}>Export CSV</Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Selection bar */}
            {selected.size > 0 ? (
              <View style={styles.selectionBar}>
                <Text style={styles.selectionText}>
                  {selected.size} selected
                </Text>
                <View style={styles.selectionActions}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.clearBtn}
                    onPress={() => setSelected(new Set())}
                  >
                    <Text style={styles.clearText}>Clear</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    style={styles.bulkDeleteBtn}
                    onPress={askBulkDelete}
                  >
                    <Image source={icTrash} style={styles.bulkDeleteIcon} />
                    <Text style={styles.bulkDeleteText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {/* List */}
            {loading && rows.length === 0 ? (
              <ActivityIndicator
                color={appColors.maroon}
                style={{ marginTop: scaleWidth(40) }}
              />
            ) : rows.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No Records found.</Text>
              </View>
            ) : (
              rows.map((u, i) => {
                const isSel = selected.has(u.id);
                const sMeta = statusMeta(u.status);
                const isDeleted = isDeletedStatus(u.status);
                return (
                  <View key={u.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        disabled={isDeleted}
                        onPress={() => toggle(u.id)}
                        style={[
                          styles.checkbox,
                          isSel && styles.checkboxOn,
                          isDeleted && styles.checkboxDisabled,
                        ]}
                      >
                        {isSel ? <Text style={styles.checkMark}>✓</Text> : null}
                      </TouchableOpacity>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {u.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.nameWrap}>
                        <Text style={styles.srNo}>#{i + 1}</Text>
                        <Text style={styles.userName} numberOfLines={1}>
                          {u.name}
                        </Text>
                        <Text style={styles.userEmail} numberOfLines={1}>
                          {u.email}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: sMeta.bg },
                        ]}
                      >
                        <Text
                          style={[styles.statusText, { color: sMeta.color }]}
                        >
                          {sMeta.label}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardActions}>
                      <View style={styles.metaCol}>
                        <Text style={styles.metaLabel}>
                          {isBroker ? 'TEAM STRENGTH' : 'PROPERTY SEARCHES'}
                        </Text>
                        <Text style={styles.metaValue}>
                          {isBroker ? u.teamStrength : u.searches}
                        </Text>
                      </View>
                      {!isBroker && u.status === 'UNCONFIRMED' ? (
                        <TouchableOpacity
                          style={styles.reinviteBtn}
                          activeOpacity={0.8}
                          onPress={() =>
                            setPendingReinvite({ email: u.email, name: u.name })
                          }
                        >
                          <Image source={icMail} style={styles.reinviteIcon} />
                          <Text style={styles.reinviteText}>Reinvite</Text>
                        </TouchableOpacity>
                      ) : null}
                      <View style={styles.actionIcons}>
                        <TouchableOpacity
                          style={styles.actionIconBtn}
                          onPress={() =>
                            navigation.navigate('AddOrgUser', {
                              kind: tab,
                              user: {
                                id: u.id,
                                name: u.name,
                                email: u.email,
                                teamStrength: u.teamStrength,
                                searchLimit: u.searchLimit,
                                brokerId: u.brokerId,
                              },
                            })
                          }
                        >
                          <Image source={icEdit} style={styles.actionEdit} />
                        </TouchableOpacity>
                        {isDeleted ? (
                          <RestoreButton
                            onPress={() =>
                              rowActions.askRestore(
                                { id: u.id, email: u.email, name: u.name },
                                tab,
                              )
                            }
                          />
                        ) : (
                          <TouchableOpacity
                            style={styles.actionIconBtn}
                            onPress={() =>
                              rowActions.askDelete(
                                { id: u.id, email: u.email, name: u.name },
                                tab,
                              )
                            }
                          >
                            <Image
                              source={icTrash}
                              style={styles.actionDelete}
                            />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })
            )}

            {/* Load More (web) */}
            {rows.length > 0 && list.hasMore ? (
              <TouchableOpacity
                style={styles.loadMoreBtn}
                activeOpacity={0.8}
                disabled={list.loadingMore}
                onPress={list.loadMore}
              >
                {list.loadingMore ? (
                  <ActivityIndicator color={appColors.maroon} />
                ) : (
                  <Text style={styles.loadMoreText}>Load More</Text>
                )}
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </ScrollView>

      <ConfirmModal
        visible={!!pendingDelete}
        title={`Delete ${
          pendingDelete?.length === 1
            ? isBroker
              ? 'broker'
              : 'agent'
            : `${pendingDelete?.length} ${tab}s`
        }?`}
        message="Deleted users can be restored later from the Deleted filter."
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => (deleting ? null : setPendingDelete(null))}
      />

      <ConfirmModal {...rowActions.modalProps} />

      <ConfirmModal
        visible={!!pendingReinvite}
        title="Reinvite Agent"
        message={`Are you sure you want to send a reinvitation email to ${
          pendingReinvite?.name || 'this agent'
        }?`}
        confirmLabel="Reinvite"
        loading={reinviting}
        onConfirm={confirmReinvite}
        onCancel={() => (reinviting ? null : setPendingReinvite(null))}
      />

      <BulkUploadSheet {...brokerUpload.sheetProps} ownerId={orgId} />
      <BulkUploadSheet {...agentUpload.sheetProps} />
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
  upgradeBox: {
    paddingVertical: scaleWidth(56),
    paddingHorizontal: scaleWidth(20),
    alignItems: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(16),
    backgroundColor: 'rgba(255,255,255,0.6)',
    marginTop: scaleWidth(8),
  },
  upgradeText: {
    ...typography(500, 16, 'gray'),
    fontStyle: 'italic',
    textAlign: 'center',
  },
  upgradeLink: {
    ...typography(600, 13, 'maroonLink'),
    fontWeight: '600',
    marginTop: scaleWidth(12),
    textDecorationLine: 'underline',
  },
  reinviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(94,23,23,0.07)',
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(8),
    marginRight: scaleWidth(8),
  },
  reinviteIcon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.maroon,
    marginRight: scaleWidth(6),
  },
  reinviteText: {
    ...typography(600, 13, 'maroon'),
    fontWeight: '600',
  },
  loadMoreBtn: {
    alignSelf: 'center',
    marginTop: scaleWidth(6),
    paddingHorizontal: scaleWidth(22),
    paddingVertical: scaleWidth(10),
    borderRadius: scaleWidth(10),
    backgroundColor: 'rgba(94,23,23,0.07)',
    minWidth: scaleWidth(120),
    alignItems: 'center',
  },
  loadMoreText: {
    ...typography(600, 14, 'maroon'),
    fontWeight: '600',
  },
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

  tabs: { flexDirection: 'row', marginBottom: scaleWidth(16) },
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

  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(14),
    zIndex: 50,
  },
  title: { ...typography(700, 19, 'coffeeDark'), fontWeight: '700' },
  statusWrap: { position: 'relative', zIndex: 50 },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(8),
  },
  statusChipText: {
    ...typography(500, 13, 'coffeeDark'),
    fontWeight: '500',
    marginRight: scaleWidth(8),
  },
  chipChevron: {
    width: scaleWidth(12),
    height: scaleWidth(12),
    tintColor: appColors.gray,
    transform: [{ rotate: '90deg' }],
  },
  statusDropdown: {
    position: 'absolute',
    top: scaleWidth(44),
    right: 0,
    minWidth: scaleWidth(180),
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(12),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    paddingVertical: scaleWidth(4),
    zIndex: 60,
    elevation: 10,
    shadowColor: '#3d2014',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(12),
  },
  statusOptionText: { ...typography(500, 14, 'coffeeDark'), fontWeight: '500' },
  statusOptionTextActive: {
    ...typography(600, 14, 'maroon'),
    fontWeight: '600',
  },
  statusCheck: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.maroon,
  },

  addBtn: {
    height: scaleWidth(52),
    borderRadius: scaleWidth(14),
    backgroundColor: appColors.maroon,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: scaleWidth(14),
    ...shadow,
    shadowOpacity: 0.18,
  },
  addPlus: {
    color: appColors.white,
    fontSize: scaleWidth(20),
    fontWeight: '500',
    marginRight: scaleWidth(8),
    marginTop: scaleWidth(-2),
  },
  addText: { ...typography(600, 16, 'white'), fontWeight: '600' },

  toolbar: { paddingVertical: scaleWidth(2), marginBottom: scaleWidth(18) },
  toolChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(10),
    marginRight: scaleWidth(10),
  },
  toolIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.coffeeDark,
    marginRight: scaleWidth(8),
  },
  toolText: { ...typography(500, 13, 'coffeeDark'), fontWeight: '500' },

  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(94,23,23,0.07)',
    borderRadius: scaleWidth(12),
    paddingVertical: scaleWidth(10),
    paddingHorizontal: scaleWidth(14),
    marginBottom: scaleWidth(14),
  },
  selectionText: { ...typography(600, 14, 'maroon'), fontWeight: '600' },
  selectionActions: { flexDirection: 'row', alignItems: 'center' },
  clearBtn: {
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(8),
    marginRight: scaleWidth(8),
  },
  clearText: { ...typography(600, 13, 'coffeeLight'), fontWeight: '600' },
  bulkDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.error,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(9),
  },
  bulkDeleteIcon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.white,
    marginRight: scaleWidth(7),
  },
  bulkDeleteText: { ...typography(600, 13, 'white'), fontWeight: '600' },

  emptyCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    paddingVertical: scaleWidth(54),
    alignItems: 'center',
    ...shadow,
  },
  emptyText: { ...typography(500, 14, 'gray'), fontWeight: '500' },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    marginBottom: scaleWidth(12),
    ...shadow,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  checkbox: {
    width: scaleWidth(20),
    height: scaleWidth(20),
    borderRadius: scaleWidth(5),
    borderWidth: 1.8,
    borderColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  checkboxOn: { backgroundColor: appColors.maroon },
  checkboxDisabled: { opacity: 0.25 },
  checkMark: {
    color: appColors.white,
    fontSize: scaleWidth(12),
    fontWeight: '700',
    lineHeight: scaleWidth(15),
  },
  avatar: {
    width: scaleWidth(38),
    height: scaleWidth(38),
    borderRadius: scaleWidth(38),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  avatarText: { ...typography(700, 16, 'white'), fontWeight: '700' },
  nameWrap: { flex: 1, paddingRight: scaleWidth(8) },
  srNo: { ...typography(500, 10, 'gray'), fontWeight: '500' },
  userName: {
    ...typography(700, 15, 'coffeeDark'),
    fontWeight: '700',
    marginTop: scaleWidth(1),
  },
  userEmail: {
    ...typography('regular', 12, 'maroon'),
    marginTop: scaleWidth(2),
  },
  statusPill: {
    borderRadius: scaleWidth(8),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(5),
  },
  statusText: {
    ...typography(700, 11, 'success'),
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: scaleWidth(14),
    paddingTop: scaleWidth(14),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.07)',
  },
  metaCol: { flex: 1 },
  metaLabel: {
    ...typography(600, 9, 'gray'),
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  metaValue: {
    ...typography(700, 14, 'coffeeDark'),
    fontWeight: '700',
    marginTop: scaleWidth(3),
  },
  actionIcons: { flexDirection: 'row' },
  actionIconBtn: {
    width: scaleWidth(38),
    height: scaleWidth(38),
    borderRadius: scaleWidth(10),
    backgroundColor: 'rgba(61,32,20,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: scaleWidth(8),
  },
  actionEdit: {
    width: scaleWidth(17),
    height: scaleWidth(17),
    tintColor: appColors.coffeeDark,
  },
  actionDelete: {
    width: scaleWidth(17),
    height: scaleWidth(17),
    tintColor: appColors.error,
  },
});
