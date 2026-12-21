import ReactNativeBlobUtil from 'react-native-blob-util';
import {read, utils} from 'xlsx';
import {store} from '../store';
import {resolveFileUrl} from '../api/files.api';
import {
  bulkAgentUpload,
  bulkBrokerUpload,
  createAuditLog,
} from '../api/userAdmin.api';
import {downloadToCache, saveLocalFile} from '../utils/documents';
import {BULK_UPLOAD_TEMPLATE_URL} from '../static';

// Bulk agent/broker upload, mirroring the web flow:
//   Download Template (xlsx) → user fills it → pick .xls/.xlsx →
//   first sheet → rows (sheet_to_json, defval null) →
//   POST /add-bulk-agents {agents, brokerId} | /add-bulk-brokers {brokers, organisationId}
//   → "Bulk Upload" audit log.
// Parsing happens on the device, like the web does in the browser.

export type BulkUploadKind = 'agent' | 'broker';
export type PickedSheet = {uri: string; name: string};

export const PICKER_CANCELLED = 'PICKER_CANCELLED';

// Template lives in the private doc bucket → signed URL, then save/share it.
export const downloadBulkTemplate = async (): Promise<void> => {
  const url = await resolveFileUrl(BULK_UPLOAD_TEMPLATE_URL);
  const file = await downloadToCache(
    url,
    'Bulk Upload Template.xlsx',
    'xlsx',
    'templates',
  );
  await saveLocalFile(file);
};

const loadPicker = () => {
  try {
    return require('@react-native-documents/picker');
  } catch {
    return null;
  }
};

// Let the user choose one Excel file (web input accepts ".xls,.xlsx").
// Returns null when the picker is dismissed.
export const pickSpreadsheet = async (): Promise<PickedSheet | null> => {
  const picker = loadPicker();
  if (!picker?.pick) {
    throw new Error('File picker is not available in this build.');
  }
  const {pick, keepLocalCopy, types, isErrorWithCode, errorCodes} = picker;
  try {
    const [res] = await pick({type: [types.xls, types.xlsx]});
    const name: string = res?.name ?? 'upload.xlsx';
    if (!/\.xlsx?$/i.test(name)) {
      throw new Error('Please choose an Excel file (.xls or .xlsx).');
    }
    // content:// (Android) / security-scoped (iOS) → a readable local copy.
    const [copy] = await keepLocalCopy({
      files: [{uri: res.uri, fileName: name}],
      destination: 'cachesDirectory',
    });
    if (copy?.status !== 'success') {
      throw new Error(copy?.copyError || 'Could not read the selected file.');
    }
    return {uri: copy.localUri, name};
  } catch (e: any) {
    if (isErrorWithCode?.(e) && e.code === errorCodes?.OPERATION_CANCELED) {
      return null;
    }
    throw e;
  }
};

// First sheet → array of row objects keyed by the header row (web parity).
export const parseSpreadsheet = async (
  file: PickedSheet,
): Promise<Record<string, unknown>[]> => {
  const path = decodeURIComponent(file.uri.replace(/^file:\/\//, ''));
  const b64 = await ReactNativeBlobUtil.fs.readFile(path, 'base64');
  const workbook = read(b64, {type: 'base64'});
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) {
    throw new Error('The file has no sheets.');
  }
  const rows = utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
  });
  if (!rows.length) {
    throw new Error('The file has no rows to upload.');
  }
  return rows;
};

const logBulkUpload = (kind: BulkUploadKind) => {
  const user: any = store.getState()?.user?.user;
  if (!user?.sub) {
    return;
  }
  const userType = String(user.groups?.[0] || user.role || '');
  createAuditLog({
    userId: user.sub,
    email: user.email ?? '',
    log_action: 'Bulk Upload',
    detail: JSON.stringify({
      detail: `Bulk ${kind === 'agent' ? 'Agent' : 'Broker'} Upload`,
    }),
    isAgent: false,
    userType,
  }).catch(() => {
    /* audit log is non-critical */
  });
};

// Parse + send. `ownerId` is the broker (agents) or organisation (brokers).
export const uploadSpreadsheet = async (opts: {
  kind: BulkUploadKind;
  file: PickedSheet;
  ownerId: string;
}): Promise<number> => {
  const rows = await parseSpreadsheet(opts.file);
  if (opts.kind === 'agent') {
    await bulkAgentUpload({agents: rows, brokerId: opts.ownerId});
  } else {
    await bulkBrokerUpload({brokers: rows, organisationId: opts.ownerId});
  }
  logBulkUpload(opts.kind);
  return rows.length;
};
