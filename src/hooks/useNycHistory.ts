import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppSelector } from '../store';
import { nycJobsSelector } from '../slices';
import { getNycSearchHistory } from '../api/nyc.api';
import type { NycLotParam } from '../types';
import {
  isPendingStatus,
  lotFromRow,
  lotKey,
  rowAddress,
  rowBorough,
  rowLatLng,
} from '../utils/nyc';

// NY search history (web NySearchHistoryTable): GET
// /search-nyc-searched-properties-by-user, with the live status of any report
// still being generated (web: rows with a cached nyc_report_search_* id) taken
// from the background NYC report jobs.

export type NycHistoryRow = {
  id: string;
  address: string;
  when: string;
  borough: string;
  status: string | null; // SUCCESS | FAILED | IN_PROGRESS | null
  downloadLink?: string;
  lot: NycLotParam | null;
  latitude?: number;
  longitude?: number;
};

const fmtWhen = (raw?: string): string => {
  if (!raw) {
    return 'N/A';
  }
  const d = new Date(raw);
  return isNaN(d.getTime())
    ? String(raw)
    : d.toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const listFrom = (res: any): any[] =>
  Array.isArray(res?.data?.data)
    ? res.data.data
    : Array.isArray(res?.data)
    ? res.data
    : Array.isArray(res)
    ? res
    : [];

export const useNycHistory = () => {
  const jobs = useAppSelector(nycJobsSelector);
  const [raw, setRaw] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const res = await getNycSearchHistory();
      if (alive.current) {
        setRaw(listFrom(res));
      }
    } catch (e: any) {
      if (alive.current) {
        setError(e?.response?.data?.message || 'Could not load NY history.');
      }
    } finally {
      if (alive.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);

  // A report finishing (or starting) changes the backend rows: refetch.
  const jobSig = Object.values(jobs)
    .map(j => `${j.key}:${j.status}`)
    .join('|');
  const firstSig = useRef(jobSig);
  useEffect(() => {
    if (jobSig !== firstSig.current) {
      firstSig.current = jobSig;
      reload();
    }
  }, [jobSig, reload]);

  const rows = useMemo<NycHistoryRow[]>(
    () =>
      raw.map((r, i) => {
        const lot = lotFromRow(r);
        const job = lot ? jobs[lotKey(lot)] : undefined;
        const coords = rowLatLng(r);
        const rowStatus = r.status ? String(r.status).toUpperCase() : null;
        // The job is the freshest knowledge for that lot.
        const status = job
          ? job.status
          : rowStatus && isPendingStatus(rowStatus)
          ? 'IN_PROGRESS'
          : rowStatus;
        return {
          id: String(r.id ?? r.searchId ?? i),
          address: rowAddress(r),
          when: fmtWhen(r.created_at ?? r.createdAt),
          borough: rowBorough(r),
          status,
          downloadLink:
            (job?.status === 'SUCCESS' ? job.downloadLink : undefined) ||
            r.download_link ||
            r.downloadLink ||
            r.zip_url ||
            undefined,
          lot,
          latitude: coords?.latitude,
          longitude: coords?.longitude,
        };
      }),
    [raw, jobs],
  );

  return { rows, loading, error, reload };
};
