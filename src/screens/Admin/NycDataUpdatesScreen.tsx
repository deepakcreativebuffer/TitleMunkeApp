import React, { useCallback, useEffect, useState } from 'react';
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
  Switch,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import type { AppScreenProps } from '../../types';
import { ConfirmModal } from '../../components/ConfirmModal';
import { notify, errorMessage } from '../../utils/notify';
import {
  DatasetRecipient,
  DatasetTracker,
  addDatasetRecipient,
  deleteDatasetRecipient,
  getDatasetUpdateHistory,
  listDatasetRecipients,
  triggerDatasetSyncNow,
} from '../../api/nycDataUpdates.api';

const gridBg = require('../../assets/images/grid-bg.png');
const icChevron = require('../../assets/images/ic-chevron.png');
const icTrash = require('../../assets/images/ic-trash.png');

/* ------------------------- helpers (web nyc-helpers) ------------------------ */

type Tone = 'success' | 'warning' | 'danger' | 'neutral';
const TONES: Record<Tone, { bg: string; fg: string }> = {
  success: { bg: '#E9F3E9', fg: '#1E8221' },
  warning: { bg: '#FFF3D9', fg: '#A2781E' },
  danger: { bg: 'rgba(220,53,69,0.15)', fg: '#B02A37' },
  neutral: { bg: '#F5F0EC', fg: '#7C6055' },
};
const STATUS: Record<string, { label: string; tone: Tone }> = {
  UPDATED: { label: 'Updated', tone: 'warning' },
  NO_CHANGE: { label: 'Up to date', tone: 'success' },
  UNCHANGED: { label: 'Up to date', tone: 'success' },
  UP_TO_DATE: { label: 'Up to date', tone: 'success' },
  CHECKED: { label: 'Up to date', tone: 'success' },
  PENDING: { label: 'Pending', tone: 'neutral' },
  ERROR: { label: 'Check failed', tone: 'danger' },
  FAILED: { label: 'Check failed', tone: 'danger' },
};

const formatDateTime = (value?: string) => {
  if (!value) {
    return '-';
  }
  const d = new Date(value);
  if (isNaN(d.getTime())) {
    return '-';
  }
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatRelative = (value?: string) => {
  if (!value) {
    return 'never';
  }
  const diff = Date.now() - new Date(value).getTime();
  if (isNaN(diff)) {
    return 'never';
  }
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  }
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};

const isValidEmail = (v: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());

const StatusPill = ({ status }: { status?: string }) => {
  const preset = STATUS[String(status || '').toUpperCase()] ?? {
    label: status || 'Unknown',
    tone: 'neutral' as Tone,
  };
  const c = TONES[preset.tone];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <Text style={[styles.pillText, { color: c.fg }]}>{preset.label}</Text>
    </View>
  );
};

const InfoRow = ({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <View style={styles.infoValueWrap}>
      <Text style={styles.infoValue}>{value}</Text>
      {sub ? <Text style={styles.infoSub}>{sub}</Text> : null}
    </View>
  </View>
);

/* --------------------------------- screen --------------------------------- */

export const NycDataUpdatesScreen = ({
  navigation,
}: AppScreenProps<'NycDataUpdates'>) => {
  const insets = useSafeAreaInsets();

  // Dataset status
  const [trackers, setTrackers] = useState<DatasetTracker[]>([]);
  const [trackersLoading, setTrackersLoading] = useState(true);
  const [trackersError, setTrackersError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // Recipients
  const [recipients, setRecipients] = useState<DatasetRecipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(true);
  const [recipientsError, setRecipientsError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [adding, setAdding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DatasetRecipient | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadTrackers = useCallback(async () => {
    setTrackersError(null);
    try {
      setTrackers(await getDatasetUpdateHistory());
    } catch (e) {
      setTrackersError(errorMessage(e, 'Failed to load dataset status.'));
    } finally {
      setTrackersLoading(false);
    }
  }, []);

  const loadRecipients = useCallback(async () => {
    setRecipientsError(null);
    try {
      setRecipients(await listDatasetRecipients());
    } catch (e) {
      setRecipientsError(errorMessage(e, 'Failed to load recipients.'));
    } finally {
      setRecipientsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrackers();
    loadRecipients();
  }, [loadTrackers, loadRecipients]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadTrackers(), loadRecipients()]);
    setRefreshing(false);
  };

  // Runs the scheduled check early. The backend emails active recipients
  // itself when it finds updates.
  const checkNow = async () => {
    setChecking(true);
    try {
      const res: any = await triggerDatasetSyncNow();
      const checked = res?.total_checked ?? res?.summary?.total_checked;
      const updated = res?.updated_count ?? res?.summary?.updated_count ?? 0;
      const failed = res?.errors?.length || 0;
      notify(
        checked != null
          ? `Checked ${checked} dataset(s): ${updated} updated, ${
              checked - updated
            } unchanged.${failed ? `\n${failed} dataset check(s) failed.` : ''}`
          : res?.message || 'NYC dataset synchronization completed.',
      );
      loadTrackers();
    } catch (e) {
      notify(errorMessage(e, 'Failed to start the dataset check'));
    } finally {
      setChecking(false);
    }
  };

  const addRecipient = async () => {
    const clean = email.trim();
    if (!clean) {
      setEmailError('Email address is required.');
      return;
    }
    if (!isValidEmail(clean)) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    setEmailError('');
    setAdding(true);
    try {
      await addDatasetRecipient(clean, true);
      notify('1 recipient(s) added');
      setEmail('');
      loadRecipients();
    } catch (e) {
      notify(errorMessage(e, 'Failed to add recipients'));
    } finally {
      setAdding(false);
    }
  };

  const toggleRecipient = async (r: DatasetRecipient, isActive: boolean) => {
    setTogglingId(r.id);
    // Optimistic flip; reverted by the reload on failure.
    setRecipients(list =>
      list.map(x => (x.id === r.id ? { ...x, is_active: isActive } : x)),
    );
    try {
      await addDatasetRecipient(r.email, isActive);
      notify(
        isActive
          ? 'Alerts enabled for this address'
          : 'Alerts paused for this address',
      );
    } catch (e) {
      notify(errorMessage(e, 'Failed to update recipient'));
    } finally {
      setTogglingId(null);
      loadRecipients();
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    setDeleting(true);
    try {
      await deleteDatasetRecipient(pendingDelete.id);
      notify('Recipient deleted successfully');
      setPendingDelete(null);
      loadRecipients();
    } catch (e) {
      notify(errorMessage(e, 'Failed to delete recipient'));
    } finally {
      setDeleting(false);
    }
  };

  const updatedCount = trackers.filter(
    t => String(t.status || '').toUpperCase() === 'UPDATED',
  ).length;
  const activeCount = recipients.filter(r => r.is_active).length;

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={appColors.maroon}
          />
        }
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + scaleWidth(10) },
          { paddingBottom: insets.bottom + scaleWidth(60) },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            activeOpacity={0.8}
            onPress={() => navigation.goBack()}
          >
            <Image source={icChevron} style={styles.backIcon} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>NYC Data Updates</Text>
          <View style={styles.backBtnPlaceholder} />
        </View>

        {/* Dataset Update Status */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Dataset Update Status</Text>
          <TouchableOpacity
            style={[styles.primaryBtn, checking && styles.btnOff]}
            activeOpacity={0.85}
            disabled={checking}
            onPress={checkNow}
          >
            {checking ? (
              <ActivityIndicator
                color={appColors.white}
                size="small"
                style={styles.btnSpinner}
              />
            ) : null}
            <Text style={styles.primaryBtnText}>
              {checking ? 'Checking...' : 'Check for Dataset Updates Now'}
            </Text>
          </TouchableOpacity>
          <View style={styles.separator} />

          {trackersLoading ? (
            <ActivityIndicator color={appColors.maroon} style={styles.loader} />
          ) : trackersError ? (
            <Text style={styles.errorText}>{trackersError}</Text>
          ) : (
            <>
              {updatedCount > 0 ? (
                <View style={styles.banner}>
                  <Text style={styles.bannerText}>
                    {updatedCount} dataset{updatedCount === 1 ? '' : 's'}{' '}
                    {updatedCount === 1 ? 'has' : 'have'} published new data
                    since the last check.
                  </Text>
                </View>
              ) : null}
              {trackers.length === 0 ? (
                <Text style={styles.emptyText}>No Records found.</Text>
              ) : (
                trackers.map((t, i) => (
                  <View
                    key={String(t.id ?? t.table_name ?? i)}
                    style={styles.datasetCard}
                  >
                    <View style={styles.datasetTop}>
                      <Text style={styles.datasetName}>
                        {t.dataset_name || t.table_name}
                      </Text>
                      <StatusPill status={t.status} />
                    </View>
                    <View style={styles.thinLine} />
                    <InfoRow
                      label="Last checked"
                      value={formatDateTime(t.last_checked_at)}
                      sub={formatRelative(t.last_checked_at)}
                    />
                    <InfoRow
                      label="Current update"
                      value={formatDateTime(t.current_updated_at)}
                    />
                    <InfoRow
                      label="Previous update"
                      value={formatDateTime(t.previous_updated_at)}
                    />
                  </View>
                ))
              )}
            </>
          )}
        </View>

        {/* Notification Recipients */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Text style={[styles.cardTitle, styles.noMargin]}>
              Notification Recipients
            </Text>
            <View style={[styles.pill, { backgroundColor: TONES.neutral.bg }]}>
              <Text style={[styles.pillText, { color: TONES.neutral.fg }]}>
                {activeCount} active of {recipients.length}
              </Text>
            </View>
          </View>
          <View style={styles.separator} />

          <Text style={styles.fieldLabel}>Email address</Text>
          <TextInput
            value={email}
            onChangeText={v => {
              setEmail(v);
              if (emailError) {
                setEmailError('');
              }
            }}
            placeholder="name@company.com"
            placeholderTextColor={appColors.gray}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!adding}
            onSubmitEditing={addRecipient}
            returnKeyType="done"
            style={[styles.input, emailError ? styles.inputError : null]}
          />
          {emailError ? (
            <Text style={styles.fieldError}>{emailError}</Text>
          ) : null}
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              (adding || !email.trim()) && styles.btnOff,
            ]}
            activeOpacity={0.85}
            disabled={adding || !email.trim()}
            onPress={addRecipient}
          >
            <Text style={styles.primaryBtnText}>
              {adding ? 'Adding...' : 'Add Recipient'}
            </Text>
          </TouchableOpacity>
          <View style={styles.separator} />

          {recipientsLoading ? (
            <ActivityIndicator color={appColors.maroon} style={styles.loader} />
          ) : recipientsError ? (
            <Text style={styles.errorText}>{recipientsError}</Text>
          ) : recipients.length === 0 ? (
            <Text style={styles.emptyText}>No Records found.</Text>
          ) : (
            recipients.map((r, i) => (
              <View key={r.id || r.email}>
                {i > 0 ? <View style={styles.thinLine} /> : null}
                <View style={styles.recipientRow}>
                  <Text style={styles.srNo}>{i + 1}</Text>
                  <View style={styles.recipientBody}>
                    <Text style={styles.recipientEmail} numberOfLines={1}>
                      {r.email}
                    </Text>
                    <Text style={styles.infoSub}>
                      Added {formatDateTime(r.created_at)}
                    </Text>
                  </View>
                  <Switch
                    value={!!r.is_active}
                    disabled={togglingId === r.id}
                    onValueChange={v => toggleRecipient(r, v)}
                    trackColor={{
                      true: appColors.maroon,
                      false: appColors.lightGray,
                    }}
                    thumbColor={appColors.white}
                    ios_backgroundColor={appColors.lightGray}
                  />
                  <TouchableOpacity
                    style={styles.trashBtn}
                    hitSlop={8}
                    onPress={() => setPendingDelete(r)}
                    accessibilityLabel={`Delete ${r.email}`}
                  >
                    <Image source={icTrash} style={styles.trashIcon} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <ConfirmModal
        visible={!!pendingDelete}
        title="Delete this recipient?"
        message={`${
          pendingDelete?.email || 'This address'
        } will stop receiving NYC dataset update alerts.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => !deleting && setPendingDelete(null)}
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
    marginBottom: scaleWidth(20),
  },
  backBtn: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  backBtnPlaceholder: { width: scaleWidth(44), height: scaleWidth(44) },
  backIcon: {
    width: scaleWidth(17),
    height: scaleWidth(17),
    tintColor: appColors.coffeeDark,
    transform: [{ scaleX: -1 }],
  },
  headerTitle: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },

  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    padding: scaleWidth(18),
    marginBottom: scaleWidth(18),
    ...shadow,
  },
  cardTitle: {
    ...typography(700, 18, 'coffeeDark'),
    fontWeight: '700',
    marginBottom: scaleWidth(14),
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noMargin: { marginBottom: 0, flexShrink: 1, marginRight: scaleWidth(8) },
  separator: {
    height: 1,
    backgroundColor: 'rgba(61,32,20,0.08)',
    marginVertical: scaleWidth(16),
  },
  thinLine: {
    height: 1,
    backgroundColor: 'rgba(61,32,20,0.07)',
    marginVertical: scaleWidth(10),
  },
  loader: { marginVertical: scaleWidth(30) },
  errorText: {
    ...typography(500, 14, 'error'),
    textAlign: 'center',
    marginVertical: scaleWidth(20),
  },
  emptyText: {
    ...typography(500, 14, 'coffeeLight'),
    fontWeight: '500',
    textAlign: 'center',
    marginVertical: scaleWidth(24),
  },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: scaleWidth(46),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.maroon,
    marginTop: scaleWidth(4),
  },
  btnOff: { opacity: 0.55 },
  btnSpinner: { marginRight: scaleWidth(8) },
  primaryBtnText: { ...typography(600, 14, 'white'), fontWeight: '600' },

  banner: {
    backgroundColor: '#FFF3D9',
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(11),
    marginBottom: scaleWidth(14),
  },
  bannerText: { ...typography(500, 13, 'warning'), color: '#A2781E' },

  datasetCard: {
    borderWidth: 1,
    borderColor: '#EADFD5',
    backgroundColor: '#FDFBF9',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(14),
    marginBottom: scaleWidth(12),
  },
  datasetTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  datasetName: {
    ...typography(600, 15, 'coffeeDark'),
    fontWeight: '600',
    flex: 1,
    marginRight: scaleWidth(10),
  },
  pill: {
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
    borderRadius: scaleWidth(20),
  },
  pillText: { ...typography(600, 12, 'coffeeDark'), fontWeight: '600' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: scaleWidth(8),
  },
  infoLabel: { ...typography('regular', 13, 'coffeeLight'), color: '#7C6055' },
  infoValueWrap: { alignItems: 'flex-end', flexShrink: 1 },
  infoValue: { ...typography(500, 13, 'coffeeDark'), textAlign: 'right' },
  infoSub: {
    ...typography('regular', 11, 'coffeeLight'),
    color: '#7C6055',
    marginTop: scaleWidth(2),
  },

  fieldLabel: {
    ...typography(500, 13, 'coffeeLight'),
    color: '#7C6055',
    marginBottom: scaleWidth(6),
  },
  input: {
    height: scaleWidth(46),
    borderWidth: 1.2,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(14),
    ...typography('regular', 14, 'coffeeDark'),
    marginBottom: scaleWidth(8),
  },
  inputError: { borderColor: appColors.error },
  fieldError: {
    ...typography(500, 12, 'error'),
    marginBottom: scaleWidth(8),
  },

  recipientRow: { flexDirection: 'row', alignItems: 'center' },
  srNo: {
    ...typography(600, 12, 'gray'),
    width: scaleWidth(22),
  },
  recipientBody: { flex: 1, marginRight: scaleWidth(8) },
  recipientEmail: { ...typography(600, 14, 'coffeeDark'), fontWeight: '600' },
  trashBtn: { marginLeft: scaleWidth(12), padding: scaleWidth(4) },
  trashIcon: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.error,
  },
});
