import ReactNativeBlobUtil from 'react-native-blob-util';
import {getSignedUrlForObject} from '../api/files.api';

/**
 * Local disk cache for chat images, keyed by the STABLE S3 `file_key` (not the
 * signed URL, which is re-generated with a new signature on every fetch — so
 * caching by URL would always miss and re-download). Once an image is fetched
 * it's stored in the app cache and reused instantly on subsequent opens.
 */

const DIR = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/chat-images`;

// fileKey -> local file:// uri (in-memory, avoids re-hitting disk each render).
const memCache: Record<string, string | undefined> = {};
// fileKey -> in-flight download (dedupes concurrent requests for the same key).
const inflight: Record<string, Promise<string> | undefined> = {};

const safeName = (k: string): string => k.replace(/[^a-zA-Z0-9._-]/g, '_');

// Synchronous peek — lets a component render straight from cache with no fl. flash.
export const peekCachedImageUri = (fileKey?: string): string | undefined =>
  fileKey ? memCache[fileKey] : undefined;

// Persist an already-local file (e.g. a just-picked group photo / sent image)
// into the cache under its stable S3 key, so it survives after the picker's
// TEMPORARY file is cleaned up. Copies the file into the cache dir rather than
// just pointing at the ephemeral uri (which would break on the next reload).
export const seedCachedImageUri = async (
  fileKey?: string,
  localUri?: string,
): Promise<void> => {
  if (!fileKey || !localUri || memCache[fileKey]) {
    return;
  }
  const path = `${DIR}/${safeName(fileKey)}`;
  try {
    if (await ReactNativeBlobUtil.fs.exists(path)) {
      memCache[fileKey] = `file://${path}`;
      return;
    }
    await ReactNativeBlobUtil.fs.mkdir(DIR).catch(() => {});
    await ReactNativeBlobUtil.fs.cp(localUri.replace('file://', ''), path);
    memCache[fileKey] = `file://${path}`;
  } catch {
    // Copy failed — fall back to the (possibly ephemeral) local uri.
    if (!memCache[fileKey]) {
      memCache[fileKey] = localUri;
    }
  }
};

// Download `url` to `path`; true on a 2xx, otherwise the partial file is removed.
const downloadTo = async (path: string, url: string): Promise<boolean> => {
  try {
    const res = await ReactNativeBlobUtil.config({path, timeout: 60000}).fetch(
      'GET',
      url,
    );
    const status = res.info?.()?.status;
    if (status && status >= 200 && status < 300) {
      return true;
    }
  } catch {
    /* fall through */
  }
  await ReactNativeBlobUtil.fs.unlink(path).catch(() => {});
  return false;
};

// Return a local file:// uri for the image, downloading it once if needed.
// Media lives in a private bucket: when the message carried no signed URL (or
// it expired), a fresh one is requested for the key via
// /get-signed-url-for-object (default bucket = chat media). Falls back to the
// given `url` if everything fails.
export const getCachedImageUri = (
  fileKey: string,
  url?: string | null,
): Promise<string> => {
  const cached = memCache[fileKey];
  if (cached) {
    return Promise.resolve(cached);
  }
  const pending = inflight[fileKey];
  if (pending) {
    return pending;
  }

  const path = `${DIR}/${safeName(fileKey)}`;
  const task = (async () => {
    try {
      if (await ReactNativeBlobUtil.fs.exists(path)) {
        memCache[fileKey] = `file://${path}`;
        return memCache[fileKey];
      }
      // Ensure the cache dir exists (mkdir throws if it already does).
      await ReactNativeBlobUtil.fs.mkdir(DIR).catch(() => {});
      let ok = !!url && (await downloadTo(path, url));
      if (!ok) {
        const signed = await getSignedUrlForObject(fileKey).catch(() => null);
        ok = !!signed && (await downloadTo(path, signed));
      }
      if (ok) {
        memCache[fileKey] = `file://${path}`;
        return memCache[fileKey] as string;
      }
      return url ?? '';
    } catch {
      return url ?? '';
    } finally {
      delete inflight[fileKey];
    }
  })();

  inflight[fileKey] = task;
  return task;
};

// The cache is content-agnostic (keyed by the stable S3 file_key, whose
// extension is preserved). These aliases make audio / PDF / other attachment
// caching read clearly at the call site.
export const getCachedFileUri = getCachedImageUri;
export const peekCachedFileUri = peekCachedImageUri;
