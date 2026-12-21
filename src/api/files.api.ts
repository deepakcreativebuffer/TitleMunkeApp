import api from './api';
import {ENV} from '../static';

// Report files (documents, ZIP, street view / parcel map) live in a private
// S3 bucket, so raw object URLs return 403. The backend hands out short-lived
// (15 min) signed URLs: GET /get-signed-url-for-object?key=<url|key>&bucket_type=doc
// -> {success, data: {accessUrl}}. Mirrors the web's getSignedUrlForObject.

// e.g. "https://title-search-storage.s3" (matches any region-style host).
const DOC_BUCKET_URL_PREFIX = `${ENV.docBucketUrl.split('.s3')[0]}.s3`;
const S3_URL_RE = /^https:\/\/[^/]*s3[^/]*\.amazonaws\.com\//i;
const ALREADY_SIGNED_RE = /[?&]X-Amz-Signature=/i;

export type BucketType = 'doc';

export const getSignedUrlForObject = async (
  key: string,
  bucketType?: BucketType,
): Promise<string> => {
  if (typeof key !== 'string' || !key.trim()) {
    throw new Error('Download link is unavailable.');
  }
  // Same rule as the web: full title-search-storage URLs need bucket_type=doc.
  const bucket =
    bucketType ?? (key.startsWith(DOC_BUCKET_URL_PREFIX) ? 'doc' : undefined);

  const res: any = await api.get('/get-signed-url-for-object', {
    params: {key, ...(bucket ? {bucket_type: bucket} : {})},
  });
  const accessUrl = res?.data?.accessUrl ?? res?.accessUrl;
  if (!res?.success || typeof accessUrl !== 'string' || !accessUrl.startsWith('https')) {
    throw new Error(res?.message || 'Failed to generate download link.');
  }
  return accessUrl;
};

// True for raw (unsigned) S3 object URLs that must be signed before use.
export const needsSigning = (url?: string | null): url is string =>
  !!url && S3_URL_RE.test(url) && !ALREADY_SIGNED_RE.test(url);

// Return a URL that can actually be fetched: S3 links are exchanged for a
// signed URL, anything else (Google images, already-signed links) is returned
// unchanged.
export const resolveFileUrl = async (url: string): Promise<string> =>
  needsSigning(url) ? getSignedUrlForObject(url) : url;
