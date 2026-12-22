import {useCallback, useEffect, useRef, useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {getSearchStatus, updateSearchHistory} from '../api/userAdmin.api';

// Web history.jsx / search-history.jsx INTERVALTIME (5 min).
const INTERVAL = 5 * 60 * 1000;

type Row = {id: string; searchId?: string; status: string};
export type RowPatch = {status: string; downloadLink?: string};

/**
 * Re-checks PA history rows that are still IN_PROGRESS, like the web history
 * tables: once when shown, then every 5 minutes while the screen is focused.
 * When a search has finished, the history record is repaired
 * (/update-search-history) and the row is patched in place. `skipSearchId` is
 * the live search SearchManager already polls.
 */
export const useInProgressRefresh = (
  rows: Row[],
  skipSearchId?: string | null,
): Record<string, RowPatch> => {
  const [patches, setPatches] = useState<Record<string, RowPatch>>({});
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const skipRef = useRef(skipSearchId);
  skipRef.current = skipSearchId;
  const patchesRef = useRef(patches);
  patchesRef.current = patches;

  const check = useCallback(async () => {
    const pending = rowsRef.current.filter(
      r =>
        r.status === 'IN_PROGRESS' &&
        !!r.searchId &&
        r.searchId !== skipRef.current &&
        !patchesRef.current[r.id],
    );
    await Promise.all(
      pending.map(async r => {
        try {
          const d: any = await getSearchStatus(r.searchId as string);
          const status = String(d?.status ?? '');
          // Web only repairs finished-OK searches.
          if (status !== 'SUCCESS') {
            return;
          }
          const downloadLink: string | undefined =
            d?.zip_url ?? d?.download_link ?? d?.downloadLink ?? undefined;
          updateSearchHistory({
            id: r.id,
            searchId: r.searchId as string,
            status,
            downloadLink,
          }).catch(() => {});
          setPatches(prev => ({...prev, [r.id]: {status, downloadLink}}));
        } catch {
          // keep the row as it is; retried on the next tick
        }
      }),
    );
  }, []);

  // New rows (first load, load more, filter change) → check right away.
  const key = rows
    .filter(r => r.status === 'IN_PROGRESS')
    .map(r => r.id)
    .join(',');
  useEffect(() => {
    if (key) {
      check();
    }
  }, [key, check]);

  useFocusEffect(
    useCallback(() => {
      const t = setInterval(check, INTERVAL);
      return () => clearInterval(t);
    }, [check]),
  );

  return patches;
};
