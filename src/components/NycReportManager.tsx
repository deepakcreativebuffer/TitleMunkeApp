import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAppDispatch, useAppSelector, store } from '../store';
import {
  isAuthenticatedSelector,
  jobFinished,
  nycJobsSelector,
  pruneFinishedJobs,
} from '../slices';
import { checkNycReport, reloadAndSeedChatbot } from '../services/nycReports';
import { notify } from '../utils/notify';

// Web polls every 15s (AdvancedPropertyDetails / NySearchHistoryTable).
const POLL_MS = 15000;

/**
 * Headless watcher for NYC report jobs (counterpart of SearchManager for PA).
 * Polls every pending job while the app is in the foreground and re-checks
 * immediately when it comes back. On SUCCESS it reloads the property and
 * seeds the NY chatbot index (web refetchDetailsAndSeedChatbot), then marks
 * the job done so any open screen updates; the user gets a short notice.
 */
export const NycReportManager = () => {
  const dispatch = useAppDispatch();
  const authed = useAppSelector(isAuthenticatedSelector);
  const jobs = useAppSelector(nycJobsSelector);
  const pending = Object.values(jobs).filter(j => j.status === 'IN_PROGRESS');
  const pendingIds = pending.map(j => j.searchId).join(',');
  const inFlight = useRef(new Set<string>());

  const tick = useCallback(async () => {
    const current = Object.values(store.getState().nycReport.jobs).filter(
      j => j.status === 'IN_PROGRESS',
    );
    await Promise.all(
      current.map(async job => {
        if (inFlight.current.has(job.searchId)) {
          return;
        }
        inFlight.current.add(job.searchId);
        try {
          const { status, downloadLink } = await checkNycReport(job.searchId);
          if (status === 'SUCCESS' && downloadLink) {
            await reloadAndSeedChatbot(job);
            dispatch(
              jobFinished({
                key: job.key,
                searchId: job.searchId,
                status: 'SUCCESS',
                downloadLink,
              }),
            );
            notify(
              job.address
                ? `${job.address} is ready.`
                : 'Your report is ready.',
              job.regenerating
                ? 'Report regenerated'
                : 'Report generated successfully!',
            );
          } else if (status === 'FAILED') {
            dispatch(
              jobFinished({
                key: job.key,
                searchId: job.searchId,
                status: 'FAILED',
              }),
            );
            notify(
              'Failed to generate report. Please try again.',
              'Report failed',
            );
          }
          // Anything else: still running, check again next tick.
        } catch {
          // Temporary error: keep polling (web does the same).
        } finally {
          inFlight.current.delete(job.searchId);
        }
      }),
    );
  }, [dispatch]);

  useEffect(() => {
    dispatch(pruneFinishedJobs());
  }, [dispatch]);

  useEffect(() => {
    if (!authed || !pendingIds) {
      return;
    }
    tick();
    const id = setInterval(() => {
      if (AppState.currentState === 'active') {
        tick();
      }
    }, POLL_MS);
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        tick();
      }
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [authed, pendingIds, tick]);

  return null;
};
