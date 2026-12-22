import {Platform, ToastAndroid} from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';

// Best-effort extension/MIME detection so QuickLook / the share sheet pick the
// right viewer for the downloaded file.
const extFrom = (s = ''): string => {
  const clean = s.split('?')[0];
  const m = clean.match(/\.([a-z0-9]{1,5})$/i);
  return m ? m[1].toLowerCase() : '';
};

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  json: 'application/json',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export type LocalFile = {path: string; ext: string};

// Remove only path-invalid characters; keep spaces and dashes for readability.
const sanitize = (s: string): string =>
  s
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

// Build a clean, human-readable filename with the correct extension.
const buildFileName = (name: string | undefined, url: string, ext: string) => {
  let base = sanitize(name ?? '');
  // If the name had no usable text, fall back to the URL's last path segment.
  if (!base) {
    const seg = decodeURIComponent(url.split('?')[0].split('/').pop() ?? '');
    base = sanitize(seg);
  }
  if (!base) {
    base = 'document';
  }
  return base.toLowerCase().endsWith('.' + ext.toLowerCase())
    ? base
    : `${base}.${ext}`;
};

// Download a remote file into the app's cache under a real, readable filename
// (NOT a random "blob…" name) and return the local path. Throws on a non-2xx
// response or timeout so callers can surface a clear error.
// `subDir` keeps same-named files from different sources (e.g. "deed.pdf" in
// two reports) from overwriting each other.
export const downloadToCache = async (
  url: string,
  name?: string,
  fallbackExt = 'pdf',
  subDir?: string,
): Promise<LocalFile> => {
  if (!url) {
    throw new Error('No file URL.');
  }
  const ext = extFrom(name) || extFrom(url) || fallbackExt;
  const fileName = buildFileName(name, url, ext);
  const dir = subDir
    ? `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${subDir}`
    : ReactNativeBlobUtil.fs.dirs.CacheDir;
  if (subDir) {
    await ReactNativeBlobUtil.fs.mkdir(dir).catch(() => {});
  }
  const path = `${dir}/${fileName}`;

  // Overwrite any previous copy so the download writes to this exact name.
  try {
    if (await ReactNativeBlobUtil.fs.exists(path)) {
      await ReactNativeBlobUtil.fs.unlink(path);
    }
  } catch {
    /* ignore */
  }

  const res = await ReactNativeBlobUtil.config({
    path,
    timeout: 60000,
  }).fetch('GET', url);
  const status = res.info?.()?.status;
  if (status && (status < 200 || status >= 300)) {
    throw new Error(`Download failed (HTTP ${status}).`);
  }
  return {path: res.path(), ext};
};

// iOS QuickLook (previewDocument) renders PDFs/images well, but it fails to
// present for plain-text and many other types. For those we use the options/
// share sheet, which reliably opens (and offers Quick Look + Save to Files).
const QUICKLOOK_EXT = new Set(['pdf', 'png', 'jpg', 'jpeg', 'heic', 'gif']);

// Present a previously-downloaded file in the native viewer.
// IMPORTANT: the caller must dismiss any React Native Modal (e.g. a loading
// overlay) BEFORE calling this — iOS cannot present these while an RN Modal is
// on screen, which makes them silently fail to appear.
export const previewLocalFile = async ({path, ext}: LocalFile) => {
  if (Platform.OS === 'ios') {
    if (QUICKLOOK_EXT.has(ext)) {
      ReactNativeBlobUtil.ios.previewDocument(path);
    } else {
      ReactNativeBlobUtil.ios.presentOptionsMenu(path);
    }
    return;
  }
  try {
    await ReactNativeBlobUtil.android.actionViewIntent(
      path,
      MIME[ext] || '*/*',
    );
  } catch {
    // No installed app handles this type (e.g. .docx/.zip on a bare device):
    // keep the file instead of failing silently.
    await saveLocalFile({path, ext}).catch(() =>
      ToastAndroid.show('No app found to open this file.', ToastAndroid.LONG),
    );
  }
};

// Share/save a previously-downloaded file via the native share sheet. Same
// modal caveat as previewLocalFile.
export const shareLocalFile = ({path, ext}: LocalFile) => {
  if (Platform.OS === 'ios') {
    ReactNativeBlobUtil.ios.presentOptionsMenu(path);
  } else {
    ReactNativeBlobUtil.android.actionViewIntent(path, MIME[ext] || '*/*');
  }
};

// "Download" a previously-downloaded file the way each platform expects:
// - iOS: options sheet (Save to Files, AirDrop, Mail, …).
// - Android 10+: copy into the public Downloads folder and confirm with a
//   toast (a ZIP has no default viewer, so a view intent often finds no app).
// - Older Android: fall back to the view intent.
// Same modal caveat as previewLocalFile.
export const saveLocalFile = async (file: LocalFile): Promise<void> => {
  if (Platform.OS === 'ios') {
    ReactNativeBlobUtil.ios.presentOptionsMenu(file.path);
    return;
  }
  if (Number(Platform.Version) >= 29) {
    const name = file.path.split('/').pop() || `download.${file.ext}`;
    await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
      {name, parentFolder: '', mimeType: MIME[file.ext] || '*/*'},
      'Download',
      file.path,
    );
    ToastAndroid.show(`Saved to Downloads: ${name}`, ToastAndroid.LONG);
    return;
  }
  await ReactNativeBlobUtil.android.actionViewIntent(
    file.path,
    MIME[file.ext] || '*/*',
  );
};

// CSV export: build the file and share it (no RN Modal is shown for these, so
// it presents directly).
const csvCell = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const shareCsvInApp = async (
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
) => {
  const csv = [headers, ...rows]
    .map(r => r.map(csvCell).join(','))
    .join('\n');
  const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${filename}`;
  await ReactNativeBlobUtil.fs.writeFile(path, csv, 'utf8');
  // Android: save to Downloads (like the web's download) — a text/csv view
  // intent throws when no spreadsheet app is installed.
  await saveLocalFile({path, ext: 'csv'});
};
