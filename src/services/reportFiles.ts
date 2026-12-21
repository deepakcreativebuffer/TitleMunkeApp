import ReactNativeBlobUtil from 'react-native-blob-util';
import {store} from '../store';
import {resolveFileUrl} from '../api/files.api';
import {
  createAuditLog,
  getSearchStatus,
  updateSearchHistory,
} from '../api/userAdmin.api';
import {downloadToCache, LocalFile} from '../utils/documents';

// Report files (PDF documents + the "all documents" ZIP) live in a private S3
// bucket. This is the single place the app turns a stored S3 link into a local
// file, mirroring the web flow:
//   raw link → GET /get-signed-url-for-object → download → (ZIP) DOWNLOAD audit log
// App-specific extras:
//   - Files are cached per source link for the session, so opening the same
//     document twice or re-saving a ZIP doesn't download it again (signed URLs
//     only last 15 min, but the local copy doesn't expire).
//   - A history row whose stored record never got its zip link (e.g. the app
//     was closed while the search ran) is resolved on tap from
//     get-search-status and written back, instead of polling every row.

const cache = new Map<string, LocalFile>();

// Short, stable folder name per source link so same-named files from
// different reports never overwrite each other.
const keyDir = (s: string): string => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = (h * 33 + s.charCodeAt(i)) % 4294967296;
  }
  return `reports/${h.toString(36)}`;
};

// Pull a readable message out of an axios / backend error.
export const fileErrorMessage = (e: any, fallback: string): string =>
  e?.response?.data?.message || e?.message || fallback;

const fetchCached = async (
  rawLink: string,
  name: string | undefined,
  fallbackExt: string,
): Promise<LocalFile> => {
  const hit = cache.get(rawLink);
  if (hit && (await ReactNativeBlobUtil.fs.exists(hit.path).catch(() => false))) {
    return hit;
  }
  const url = await resolveFileUrl(rawLink);
  const file = await downloadToCache(url, name, fallbackExt, keyDir(rawLink));
  cache.set(rawLink, file);
  return file;
};

// Same audit entry the web writes when a report ZIP is downloaded.
const logZipDownload = (zipUrl: string) => {
  const user: any = store.getState()?.user?.user;
  if (!user?.sub) {
    return;
  }
  const userType = String(user.groups?.[0] || user.role || 'broker');
  createAuditLog({
    userId: user.sub,
    email: user.email ?? '',
    log_action: 'DOWNLOAD',
    detail: JSON.stringify({zipUrl}),
    isAgent: userType.toLowerCase() === 'agent',
    userType,
  }).catch(() => {
    /* audit log is non-critical */
  });
};

// Open-for-viewing: a single report document (PDF).
export const fetchReportDocument = (rawUrl: string, name?: string) =>
  fetchCached(rawUrl, name, 'pdf');

export class ReportNotReadyError extends Error {}

// Find the ZIP link for a search when the caller doesn't have one yet.
const lookupZipLink = async (
  searchId: string,
  historyId?: string,
): Promise<string> => {
  const d: any = await getSearchStatus(searchId);
  const status = String(d?.status ?? '');
  const link: string | undefined = d?.zip_url ?? d?.download_link ?? d?.downloadLink;
  if (status === 'SUCCESS' && link) {
    if (historyId) {
      // Repair the history record (the web does this while polling).
      updateSearchHistory({id: historyId, searchId, status, downloadLink: link}).catch(
        () => {},
      );
    }
    return link;
  }
  if (status === 'IN_PROGRESS') {
    const pct = d?.percent_completion;
    throw new ReportNotReadyError(
      `The report is still being generated${pct ? ` (${pct}%)` : ''}. Try again once it's complete.`,
    );
  }
  throw new ReportNotReadyError(
    status === 'FAILED' || status === 'STOPPED'
      ? 'This search did not complete, so there is no report to download.'
      : 'The report download is not available yet.',
  );
};

// Download the report ZIP to the app cache. Returns the local file and the
// raw link it came from (callers may keep it to skip the lookup next time).
export const fetchReportZip = async (opts: {
  rawLink?: string | null;
  searchId?: string | null;
  historyId?: string | null;
  address?: string;
}): Promise<{file: LocalFile; rawLink: string}> => {
  let rawLink = opts.rawLink || '';
  if (!rawLink) {
    if (!opts.searchId) {
      throw new ReportNotReadyError('The report download is not available yet.');
    }
    rawLink = await lookupZipLink(opts.searchId, opts.historyId ?? undefined);
  }
  const name = opts.address && opts.address !== '—' ? `${opts.address}.zip` : undefined;
  const file = await fetchCached(rawLink, name, 'zip');
  logZipDownload(rawLink);
  return {file, rawLink};
};
