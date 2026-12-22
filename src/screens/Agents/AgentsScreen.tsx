import React, {
  useState,
  useCallback,
  useMemo,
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
import { ENV } from '../../config/env';
import { errorMessage, notify } from '../../utils/notify';
import { CurrentUserAvatar } from '../../components/CurrentUserAvatar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { appColors, typography, scaleWidth } from '../../global';
import { useDrawer } from '../../context/DrawerContext';
import { useAppSelector } from '../../store';
import { userProfileSelector } from '../../slices';
import { useFetch } from '../../hooks';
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
import { shareCsvInApp } from '../../utils/documents';
import { AppStackParamList } from '../../types';
import {
  getBrokerAgentDetails,
  getBrokerDetails,
  userBulkDelete,
  reinviteUser,
} from '../../api/userAdmin.api';

const gridBg = require('../../assets/images/grid-bg.png');
const icMenu = require('../../assets/images/ic-menu.png');
const icChevron = require('../../assets/images/ic-chevron.png');
const icDownload = require('../../assets/images/ic-download.png');
const icUpload = require('../../assets/images/ic-upload.png');
const icTrash = require('../../assets/images/ic-trash.png');
const icEdit = require('../../assets/images/ic-edit.png');
const icEye = require('../../assets/images/ic-eye.png');
const icMail = require('../../assets/images/ic-mail.png');
const icCheckPlain = require('../../assets/images/ic-check-plain.png');

type Agent = {
  id: string;
  name: string;
  email: string;
  searchLimit: string;
  searches: number;
  lastLogin: string;
  status: string; // raw: ACTIVE | UNCONFIRMED | DELETED | ...
};

const mapAgents = (res: any): Agent[] => {
  const list: any[] =
    (Array.isArray(res) ? res : null) ??
    res?.items ??
    res?.agents ??
    res?.data?.getBrokerAgentDetails?.items ??
    res?.data?.items ??
    (Array.isArray(res?.data) ? res.data : []);
  return list.map((a, i) => ({
    id: String(a.agentId ?? a.id ?? a.userId ?? i),
    name: a.name ?? a.agentName ?? a.fullName ?? '—',
    email: a.email ?? '',
    searchLimit: String(a.searchLimit ?? '10'),
    searches: Number(
      a.totalSearches ?? a.searchCount ?? a.searchesThisMonth ?? 0,
    ),
    lastLogin: a.lastLogin
      ? new Date(a.lastLogin).toLocaleString('en-US', {
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—',
    status: String(a.status ?? '').toUpperCase(),
  }));
};

// Status filter options (map to the agent `status` values).
const STATUS_OPTIONS = [
  { label: 'All Status', value: 'ALL' },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Unconfirmed', value: 'UNCONFIRMED' },
  { label: 'Deleted', value: 'DELETED' },
];

const agentStatusMeta = (
  status: string,
): { label: string; bg: string; color: string } => {
  const s = status.toUpperCase();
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
    label: status ? status.charAt(0) + status.slice(1).toLowerCase() : '—',
    bg: 'rgba(120,120,120,0.14)',
    color: appColors.gray,
  };
};

const SECONDARY = [
  { key: 'download', label: 'Download Template', icon: icDownload },
  { key: 'upload', label: 'Upload Template', icon: icUpload },
  { key: 'export', label: 'Export CSV', icon: icDownload },
] as const;
type SecondaryKey = (typeof SECONDARY)[number]['key'];

export const AgentsScreen = () => {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawer();
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const profile = useAppSelector(userProfileSelector);
  const brokerId = profile?.sub;
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const fetcher = useCallback(
    () => getBrokerAgentDetails(brokerId as string, true),
    [brokerId],
  );
  const { data, loading, reload } = useFetch(fetcher, [brokerId]);
  const allAgents = useMemo(() => (data ? mapAgents(data) : []), [data]);

  // Web disables the template buttons for a broker under an organisation
  // (the org uploads for them) or on the Explore plan.
  const brokerFetcher = useCallback(
    () => (brokerId ? getBrokerDetails(brokerId) : Promise.resolve(null)),
    [brokerId],
  );
  const { data: rawBroker } = useFetch(brokerFetcher, [brokerId]);
  const brokerDetail: any = useMemo(
    () => (rawBroker as any)?.data ?? rawBroker,
    [rawBroker],
  );
  // Web manage-agents: an Explore Plan broker gets an "Upgrade your plan"
  // panel instead of the agents list; under an organisation (the org manages
  // its agents) Add Agent and the templates are disabled.
  const isExplore = brokerDetail?.planType === 'EXPLORE_PLAN';
  const underOrg = !!brokerDetail?.isUnderOrganisation;
  const templateLocked = underOrg || isExplore;

  const bulk = useBulkUpload({ kind: 'agent', onUploaded: reload });
  const rowActions = useDeleteRestoreUser(reload);

  // Status filter (client-side, same as the web).
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [statusOpen, setStatusOpen] = useState(false);
  const agents = useMemo(
    () =>
      statusFilter === 'ALL'
        ? allAgents
        : allAgents.filter(a => a.status === statusFilter),
    [allAgents, statusFilter],
  );
  const statusLabel =
    STATUS_OPTIONS.find(o => o.value === statusFilter)?.label ?? 'All Status';

  // Refresh the list when returning from the Add/Edit Agent screen.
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
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  // Delete (bulk or single) with a confirmation modal.
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Deleted agents can't be selected (web canBulkSelectRow).
  const askBulkDelete = useCallback(() => {
    const deleted = new Set(
      allAgents.filter(a => isDeletedStatus(a.status)).map(a => a.id),
    );
    const ids = Array.from(selected).filter(id => !deleted.has(id));
    if (ids.length > 0) {
      setPendingDelete(ids);
    }
  }, [selected, allAgents]);

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete?.length) {
      return;
    }
    setDeleting(true);
    try {
      await userBulkDelete(
        pendingDelete.map(id => ({ userType: 'agent', userId: id })),
      );
      setPendingDelete(null);
      setSelected(new Set());
      reload();
    } catch {
      // keep modal open
    } finally {
      setDeleting(false);
    }
  }, [pendingDelete, reload]);

  // Reinvite (unconfirmed agents only) with a confirmation modal.
  const [pendingReinvite, setPendingReinvite] = useState<Agent | null>(null);
  const [reinviting, setReinviting] = useState(false);

  const confirmReinvite = useCallback(async () => {
    if (!pendingReinvite?.email) {
      setPendingReinvite(null);
      return;
    }
    setReinviting(true);
    try {
      await reinviteUser({ email: pendingReinvite.email });
      setPendingReinvite(null);
      notify('Reinvitation sent successfully');
    } catch (e: any) {
      // keep modal open on failure
      notify(errorMessage(e, 'Failed to send reinvitation'));
    } finally {
      setReinviting(false);
    }
  }, [pendingReinvite]);

  // Same columns as the web export.
  const onExport = useCallback(() => {
    shareCsvInApp(
      `agents-${statusFilter.toLowerCase()}.csv`,
      [
        'Sr. No.',
        'Agent Name',
        'Email',
        'Searches This Month',
        'Last Login',
        'Status',
      ],
      agents.map((a, i) => [
        i + 1,
        a.name || '-',
        a.email || '-',
        a.searches,
        a.lastLogin === '—' ? '-' : a.lastLogin,
        a.status,
      ]),
    ).catch(() => Alert.alert('Export failed', 'Could not generate the CSV.'));
  }, [agents, statusFilter]);

  const onSecondary = (key: SecondaryKey) => {
    if (key === 'export') {
      onExport();
    } else if (key === 'download') {
      bulk.downloadTemplate();
    } else {
      bulk.openSheet();
    }
  };
  const secondaryDisabled = (key: SecondaryKey) =>
    key === 'export'
      ? agents.length === 0
      : templateLocked || (key === 'download' && bulk.downloading);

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
          <Text style={styles.headerTitle}>Agents</Text>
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

        {/* Title + filter */}
        <View style={styles.titleRow}>
          <Text style={styles.title}>All Agents</Text>
          {isExplore ? null : (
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
          )}
        </View>

        {isExplore ? (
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
            {/* Add agent */}
            <TouchableOpacity
              activeOpacity={0.9}
              style={[styles.addBtn, underOrg && styles.toolChipDisabled]}
              disabled={underOrg}
              onPress={() => navigation.navigate('AddAgent')}
            >
              <Text style={styles.addPlus}>+</Text>
              <Text style={styles.addText}>Add Agent</Text>
            </TouchableOpacity>

            {/* Secondary actions */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.toolbar}
            >
              {SECONDARY.map(a => {
                const off = secondaryDisabled(a.key);
                return (
                  <TouchableOpacity
                    key={a.key}
                    style={[styles.toolChip, off && styles.toolChipDisabled]}
                    activeOpacity={0.8}
                    disabled={off}
                    onPress={() => onSecondary(a.key)}
                  >
                    {a.key === 'download' && bulk.downloading ? (
                      <ActivityIndicator
                        size="small"
                        color={appColors.coffeeDark}
                        style={styles.toolSpinner}
                      />
                    ) : (
                      <Image source={a.icon} style={styles.toolIcon} />
                    )}
                    <Text style={styles.toolText}>{a.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Selection action bar (visible when agents are selected) */}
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
            {loading ? (
              <ActivityIndicator
                color={appColors.maroon}
                style={{ marginTop: scaleWidth(40) }}
              />
            ) : agents.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No Records found.</Text>
              </View>
            ) : (
              agents.map((a, i) => {
                const isSel = selected.has(a.id);
                const sMeta = agentStatusMeta(a.status);
                const isDeleted = isDeletedStatus(a.status);
                return (
                  <View key={a.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        disabled={isDeleted}
                        onPress={() => toggle(a.id)}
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
                          {a.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.nameWrap}>
                        <Text style={styles.srNo}>#{i + 1}</Text>
                        <Text style={styles.agentName}>{a.name}</Text>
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

                    <View style={styles.metaRow}>
                      <View style={styles.metaCol}>
                        <Text style={styles.metaLabel}>
                          SEARCHES THIS MONTH
                        </Text>
                        <Text style={styles.metaValue}>{a.searches}</Text>
                      </View>
                      <View style={styles.metaCol}>
                        <Text style={styles.metaLabel}>LAST LOGIN</Text>
                        <Text style={styles.metaValue}>{a.lastLogin}</Text>
                      </View>
                    </View>

                    <View style={styles.cardActions}>
                      {isDeleted ? (
                        <RestoreButton
                          onPress={() =>
                            rowActions.askRestore(
                              { id: a.id, email: a.email, name: a.name },
                              'agent',
                            )
                          }
                        />
                      ) : a.status === 'UNCONFIRMED' ? (
                        <TouchableOpacity
                          style={styles.reinviteBtn}
                          activeOpacity={0.8}
                          onPress={() => setPendingReinvite(a)}
                        >
                          <Image source={icMail} style={styles.reinviteIcon} />
                          <Text style={styles.reinviteText}>Reinvite</Text>
                        </TouchableOpacity>
                      ) : (
                        // Keep the action icons right-aligned when there's no Reinvite.
                        <View />
                      )}
                      <View style={styles.actionIcons}>
                        <TouchableOpacity
                          style={styles.actionIconBtn}
                          onPress={() =>
                            navigation.navigate('AgentDetails', {
                              agentId: a.id,
                              name: a.name,
                            })
                          }
                        >
                          <Image source={icEye} style={styles.actionView} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.actionIconBtn}
                          onPress={() =>
                            navigation.navigate('AddAgent', {
                              agent: {
                                id: a.id,
                                name: a.name,
                                email: a.email,
                                searchLimit: a.searchLimit,
                              },
                            })
                          }
                        >
                          <Image source={icEdit} style={styles.actionEdit} />
                        </TouchableOpacity>
                        {isDeleted ? null : (
                          <TouchableOpacity
                            style={styles.actionIconBtn}
                            onPress={() =>
                              rowActions.askDelete(
                                { id: a.id, email: a.email, name: a.name },
                                'agent',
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
          </>
        )}
      </ScrollView>

      <ConfirmModal
        visible={!!pendingDelete}
        title={
          (pendingDelete?.length ?? 0) > 1
            ? `Delete ${pendingDelete?.length} agents?`
            : 'Delete agent?'
        }
        message="Deleted agents can be restored later from the Deleted filter."
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => (deleting ? null : setPendingDelete(null))}
      />

      <ConfirmModal
        visible={!!pendingReinvite}
        title="Reinvite Agent"
        message={`Send a reinvitation email to ${
          pendingReinvite?.name || 'this agent'
        }?`}
        confirmLabel="Reinvite"
        loading={reinviting}
        onConfirm={confirmReinvite}
        onCancel={() => (reinviting ? null : setPendingReinvite(null))}
      />

      <ConfirmModal {...rowActions.modalProps} />

      <BulkUploadSheet {...bulk.sheetProps} ownerId={brokerId} />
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

  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(14),
    zIndex: 50,
  },
  title: {
    ...typography(700, 19, 'coffeeDark'),
    fontWeight: '700',
  },
  statusWrap: {
    position: 'relative',
    zIndex: 50,
  },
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
  statusOptionText: {
    ...typography(500, 14, 'coffeeDark'),
    fontWeight: '500',
  },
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
  addText: {
    ...typography(600, 16, 'white'),
    fontWeight: '600',
  },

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
  selectionText: {
    ...typography(600, 14, 'maroon'),
    fontWeight: '600',
  },
  selectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  clearBtn: {
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(8),
    marginRight: scaleWidth(8),
  },
  clearText: {
    ...typography(600, 13, 'coffeeLight'),
    fontWeight: '600',
  },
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
  bulkDeleteText: {
    ...typography(600, 13, 'white'),
    fontWeight: '600',
  },

  toolbar: {
    paddingVertical: scaleWidth(2),
    marginBottom: scaleWidth(18),
  },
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
  toolChipDanger: {
    borderColor: 'rgba(193,52,52,0.4)',
    backgroundColor: 'rgba(193,52,52,0.06)',
  },
  toolChipDisabled: {
    opacity: 0.45,
  },
  toolIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.coffeeDark,
    marginRight: scaleWidth(8),
  },
  toolText: {
    ...typography(500, 13, 'coffeeDark'),
    fontWeight: '500',
  },
  toolSpinner: {
    marginRight: scaleWidth(8),
  },
  toolIconDanger: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.error,
    marginRight: scaleWidth(8),
  },
  toolTextDanger: {
    ...typography(600, 13, 'error'),
    fontWeight: '600',
  },

  emptyCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    paddingVertical: scaleWidth(54),
    alignItems: 'center',
    ...shadow,
  },
  emptyText: {
    ...typography(500, 14, 'gray'),
    fontWeight: '500',
  },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    marginBottom: scaleWidth(12),
    ...shadow,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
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
  checkboxOn: {
    backgroundColor: appColors.maroon,
  },
  checkboxDisabled: {
    opacity: 0.25,
  },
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
  avatarText: {
    ...typography(700, 16, 'white'),
    fontWeight: '700',
  },
  nameWrap: { flex: 1 },
  srNo: {
    ...typography(500, 10, 'gray'),
    fontWeight: '500',
  },
  agentName: {
    ...typography(700, 15, 'coffeeDark'),
    fontWeight: '700',
    marginTop: scaleWidth(1),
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

  metaRow: {
    flexDirection: 'row',
    marginTop: scaleWidth(14),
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

  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: scaleWidth(14),
    paddingTop: scaleWidth(14),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.07)',
  },
  reinviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(94,23,23,0.07)',
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(9),
  },
  reinviteIcon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.maroon,
    marginRight: scaleWidth(7),
  },
  reinviteText: {
    ...typography(600, 13, 'maroon'),
    fontWeight: '600',
  },
  actionIcons: {
    flexDirection: 'row',
  },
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
  actionView: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.maroon,
  },
  actionDelete: {
    width: scaleWidth(17),
    height: scaleWidth(17),
    tintColor: appColors.error,
  },
});
