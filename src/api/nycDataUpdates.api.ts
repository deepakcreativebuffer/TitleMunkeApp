import api from './api';
import { ENV } from '../config/env';

// Admin → Settings → NYC Data Updates. Same endpoints as the web
// (service/nycDataUpdates.js), served from ENV.nycDatasetApiUrl. The shared
// client adds the auth headers and unwraps `response.data`.
const url = (path: string) => `${ENV.nycDatasetApiUrl}${path}`;

export type DatasetTracker = {
  id?: string;
  dataset_name?: string;
  table_name?: string;
  status?: string;
  last_checked_at?: string;
  current_updated_at?: string;
  previous_updated_at?: string;
  [k: string]: any;
};

export type DatasetRecipient = {
  id: string;
  email: string;
  is_active: boolean;
  created_at?: string;
};

export const getDatasetUpdateHistory = async (): Promise<DatasetTracker[]> => {
  const res: any = await api.get(url('/get-nyc-dataset-update-history'));
  const list = res?.records ?? res?.trackers ?? res?.data ?? [];
  return Array.isArray(list) ? list : [];
};

export const triggerDatasetSyncNow = (): Promise<any> =>
  api.post(url('/trigger-nyc-dataset-sync-now'), {}) as unknown as Promise<any>;

export const listDatasetRecipients = async (): Promise<DatasetRecipient[]> => {
  const res: any = await api.get(url('/list-dataset-notification-recipients'));
  const list = res?.recipients ?? res?.data ?? [];
  return Array.isArray(list) ? list : [];
};

// Upserts on email: also used to switch alerts on/off for an address.
export const addDatasetRecipient = (email: string, isActive = true) =>
  api.post(url('/add-dataset-notification-recipient'), {
    email,
    is_active: isActive,
  }) as unknown as Promise<any>;

export const deleteDatasetRecipient = (id: string) =>
  api.delete(url('/delete-dataset-notification-recipient'), {
    data: { id },
  }) as unknown as Promise<any>;
