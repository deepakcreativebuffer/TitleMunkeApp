import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {appColors, typography, scaleWidth} from '../global';
import {fetchBrokersInOrganisation} from '../api/userAdmin.api';
import {
  BulkUploadKind,
  PickedSheet,
  downloadBulkTemplate,
  pickSpreadsheet,
  uploadSpreadsheet,
} from '../services/bulkUpload';
import {errorMessage, notify} from '../utils/notify';

const icDownload = require('../assets/images/ic-download.png');
const icUpload = require('../assets/images/ic-upload.png');

type Broker = {id: string; name: string; email?: string};

const toBrokers = (res: any): Broker[] => {
  const d = res?.data ?? res;
  const list: any[] = Array.isArray(d)
    ? d
    : d?.items ?? d?.brokers ?? res?.items ?? res?.brokers ?? [];
  return list
    .map(b => ({
      id: String(b.brokerId ?? b.id ?? ''),
      name: b.name ?? b.brokerName ?? b.email ?? '—',
      email: b.email,
    }))
    .filter(b => b.id);
};

/**
 * Bulk upload, same steps as the web BulkUploadModal:
 *   1. Download Template  2. (org uploading agents) Select Broker
 *   3. Choose the filled .xls/.xlsx  → Upload
 * `ownerId` is the broker (agents) or organisation (brokers) the rows go to;
 * omit it for agents when the broker must be picked in the sheet.
 */
export const BulkUploadSheet = ({
  visible,
  kind,
  ownerId,
  onClose,
  onDownloadTemplate,
  onUploaded,
}: {
  visible: boolean;
  kind: BulkUploadKind;
  ownerId?: string;
  onClose: () => void;
  onDownloadTemplate: () => void;
  onUploaded: (count: number) => void;
}) => {
  const insets = useSafeAreaInsets();
  const pickBroker = kind === 'agent' && !ownerId;
  const [file, setFile] = useState<PickedSheet | null>(null);
  const [brokerId, setBrokerId] = useState('');
  const [brokers, setBrokers] = useState<Broker[]>([]);
  const [brokersLoading, setBrokersLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  // Reset each time the sheet opens (web clears on close).
  useEffect(() => {
    if (!visible) {
      return;
    }
    setFile(null);
    setBrokerId('');
    setError('');
    if (pickBroker) {
      setBrokersLoading(true);
      fetchBrokersInOrganisation()
        .then(res => setBrokers(toBrokers(res)))
        .catch(() => setBrokers([]))
        .finally(() => setBrokersLoading(false));
    }
  }, [visible, pickBroker]);

  const choose = useCallback(async () => {
    setError('');
    try {
      const picked = await pickSpreadsheet();
      if (picked) {
        setFile(picked);
      }
    } catch (e) {
      setError(errorMessage(e, 'Could not open the file.'));
    }
  }, []);

  const target = pickBroker ? brokerId : ownerId ?? '';
  const canUpload = !!file && !!target && !uploading;

  const upload = useCallback(async () => {
    if (!file) {
      setError('Please select a file');
      return;
    }
    if (!target) {
      setError('Please select a broker');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const count = await uploadSpreadsheet({kind, file, ownerId: target});
      onUploaded(count);
    } catch (e) {
      setError(errorMessage(e, 'Bulk upload failed'));
    } finally {
      setUploading(false);
    }
  }, [file, target, kind, onUploaded]);

  const plural = kind === 'agent' ? 'Agents' : 'Brokers';
  const fileStep = pickBroker ? 3 : 2;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={uploading ? undefined : onClose}>
      <View style={styles.flex}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={uploading ? undefined : onClose}
        />
        <View
          style={[styles.sheet, {paddingBottom: insets.bottom + scaleWidth(14)}]}>
          <View style={styles.handle} />
          <Text style={styles.title}>Bulk Upload {plural}</Text>
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled">
            <Text style={styles.step}>Step 1: Download Template</Text>
            <TouchableOpacity
              style={styles.outlineBtn}
              activeOpacity={0.8}
              disabled={uploading}
              onPress={onDownloadTemplate}>
              <Image source={icDownload} style={styles.outlineIcon} />
              <Text style={styles.outlineText}>Download XLSX Template</Text>
            </TouchableOpacity>

            {pickBroker ? (
              <>
                <Text style={styles.step}>Step 2: Select Broker</Text>
                <View style={styles.brokerBox}>
                  {brokersLoading ? (
                    <ActivityIndicator
                      color={appColors.maroon}
                      style={styles.brokerLoading}
                    />
                  ) : brokers.length === 0 ? (
                    <Text style={styles.empty}>No brokers found.</Text>
                  ) : (
                    <ScrollView nestedScrollEnabled style={styles.brokerList}>
                      {brokers.map(b => {
                        const active = b.id === brokerId;
                        return (
                          <TouchableOpacity
                            key={b.id}
                            style={styles.brokerRow}
                            activeOpacity={0.7}
                            disabled={uploading}
                            onPress={() => setBrokerId(b.id)}>
                            <View style={[styles.radio, active && styles.radioOn]}>
                              {active ? <View style={styles.radioDot} /> : null}
                            </View>
                            <View style={styles.flex}>
                              <Text
                                style={[styles.brokerName, active && styles.brokerNameOn]}
                                numberOfLines={1}>
                                {b.name}
                              </Text>
                              {b.email && b.email !== b.name ? (
                                <Text style={styles.brokerEmail} numberOfLines={1}>
                                  {b.email}
                                </Text>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>
              </>
            ) : null}

            <Text style={styles.step}>Step {fileStep}: Upload File</Text>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={uploading}
              style={[styles.dropZone, file && styles.dropZoneOn]}
              onPress={choose}>
              {file ? (
                <>
                  <Text style={styles.fileName} numberOfLines={2}>
                    {file.name}
                  </Text>
                  <Text style={styles.changeFile}>Change File</Text>
                </>
              ) : (
                <>
                  <Image source={icUpload} style={styles.dropIcon} />
                  <Text style={styles.dropText}>Tap to choose an Excel file</Text>
                  <Text style={styles.dropHint}>.xls or .xlsx</Text>
                </>
              )}
            </TouchableOpacity>

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.footerBtn, styles.cancelBtn]}
              activeOpacity={0.8}
              disabled={uploading}
              onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.footerBtn,
                styles.uploadBtn,
                !canUpload && styles.uploadBtnDisabled,
              ]}
              activeOpacity={0.9}
              disabled={!canUpload}
              onPress={upload}>
              {uploading ? (
                <ActivityIndicator color={appColors.white} />
              ) : (
                <Text style={styles.uploadText}>Upload</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

/**
 * Screen-side state for the sheet + the template download. The download
 * shows the native share/save UI, which iOS can't present over an RN Modal,
 * so the sheet is closed first and the download starts once it's gone.
 */
export const useBulkUpload = (opts: {
  kind: BulkUploadKind;
  onUploaded?: () => void;
}) => {
  const {kind, onUploaded} = opts;
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const downloadTemplate = useCallback(async () => {
    setDownloading(true);
    try {
      await downloadBulkTemplate();
    } catch (e) {
      notify(errorMessage(e, 'Could not download the template.'), 'Download failed');
    } finally {
      setDownloading(false);
    }
  }, []);

  const sheetProps = useMemo(
    () => ({
      visible: open,
      kind,
      onClose: () => setOpen(false),
      onDownloadTemplate: () => {
        setOpen(false);
        setTimeout(downloadTemplate, 450);
      },
      onUploaded: (count: number) => {
        setOpen(false);
        notify(
          `${count} ${kind === 'agent' ? 'agent' : 'broker'}${
            count === 1 ? '' : 's'
          } submitted.`,
          `${kind === 'agent' ? 'Agents' : 'Brokers'} added successfully`,
        );
        onUploaded?.();
      },
    }),
    [open, kind, downloadTemplate, onUploaded],
  );

  return {
    openSheet: () => setOpen(true),
    downloadTemplate,
    downloading,
    sheetProps,
  };
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  backdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'},
  sheet: {
    maxHeight: '88%',
    backgroundColor: appColors.white,
    borderTopLeftRadius: scaleWidth(22),
    borderTopRightRadius: scaleWidth(22),
    paddingHorizontal: scaleWidth(20),
    paddingTop: scaleWidth(10),
  },
  handle: {
    alignSelf: 'center',
    width: scaleWidth(40),
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(61,32,20,0.15)',
    marginBottom: scaleWidth(12),
  },
  title: {...typography(700, 17, 'coffeeDark'), fontWeight: '700'},
  body: {flexGrow: 0},
  bodyContent: {paddingBottom: scaleWidth(8)},
  step: {
    ...typography(600, 13, 'coffeeLight'),
    fontWeight: '600',
    marginTop: scaleWidth(18),
    marginBottom: scaleWidth(8),
  },
  outlineBtn: {
    height: scaleWidth(46),
    borderRadius: scaleWidth(12),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.coffeeDark,
    marginRight: scaleWidth(8),
  },
  outlineText: {...typography(600, 14, 'coffeeDark'), fontWeight: '600'},
  brokerBox: {
    borderRadius: scaleWidth(12),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    overflow: 'hidden',
  },
  brokerList: {maxHeight: scaleWidth(200)},
  brokerLoading: {paddingVertical: scaleWidth(18)},
  brokerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(11),
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(61,32,20,0.06)',
  },
  radio: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    borderRadius: scaleWidth(9),
    borderWidth: 1.8,
    borderColor: appColors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  radioOn: {borderColor: appColors.maroon},
  radioDot: {
    width: scaleWidth(8),
    height: scaleWidth(8),
    borderRadius: scaleWidth(4),
    backgroundColor: appColors.maroon,
  },
  brokerName: {...typography('regular', 14, 'coffeeDark')},
  brokerNameOn: {color: appColors.maroon, fontWeight: '700'},
  brokerEmail: {...typography('regular', 12, 'gray'), marginTop: 1},
  empty: {
    ...typography('regular', 14, 'gray'),
    textAlign: 'center',
    paddingVertical: scaleWidth(18),
  },
  dropZone: {
    height: scaleWidth(128),
    borderRadius: scaleWidth(14),
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: appColors.inputBorder,
    backgroundColor: '#FBF9F8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: scaleWidth(16),
  },
  dropZoneOn: {
    borderColor: appColors.maroon,
    backgroundColor: 'rgba(94,23,23,0.05)',
  },
  dropIcon: {
    width: scaleWidth(30),
    height: scaleWidth(30),
    tintColor: '#B6AAA5',
    marginBottom: scaleWidth(8),
  },
  dropText: {...typography(500, 14, 'coffeeLight'), fontWeight: '500'},
  dropHint: {...typography('regular', 12, 'gray'), marginTop: 2},
  fileName: {
    ...typography(600, 14, 'coffeeDark'),
    fontWeight: '600',
    textAlign: 'center',
  },
  changeFile: {
    ...typography(500, 12, 'gray'),
    marginTop: scaleWidth(8),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
    borderRadius: scaleWidth(6),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    backgroundColor: appColors.white,
    overflow: 'hidden',
  },
  error: {
    ...typography(500, 13, 'error'),
    marginTop: scaleWidth(12),
  },
  footer: {
    flexDirection: 'row',
    marginTop: scaleWidth(14),
  },
  footerBtn: {
    flex: 1,
    height: scaleWidth(48),
    borderRadius: scaleWidth(12),
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    marginRight: scaleWidth(10),
  },
  cancelText: {...typography(600, 15, 'coffeeDark'), fontWeight: '600'},
  uploadBtn: {backgroundColor: appColors.maroon},
  uploadBtnDisabled: {opacity: 0.45},
  uploadText: {...typography(600, 15, 'white'), fontWeight: '600'},
});
