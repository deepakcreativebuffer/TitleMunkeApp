import { createSlice, isAnyOf, PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../store/rootReducer';
import { logout } from './user.slice';
import { logoutThunk } from '../thunks';

// NYC report generation jobs, one per tax lot. The web keeps the pending
// searchId in localStorage (`nyc_report_search_${boro}_${block}_${lot}`) and
// polls GET /search-history-by-search-id every 15s while the page is open.
// Here the job is persisted (redux-persist) and NycReportManager polls it in
// the background, so a report keeps updating after leaving the screen and
// resumes after an app restart.

export type NycJobStatus = 'IN_PROGRESS' | 'SUCCESS' | 'FAILED';

export type NycReportJob = {
  key: string; // lotKey(boro, block, lot)
  searchId: string;
  boro: string;
  block: string;
  lot: string;
  address?: string;
  fromDoc?: boolean;
  regenerating?: boolean;
  status: NycJobStatus;
  downloadLink?: string;
  startedAt: number;
  finishedAt?: number;
};

type State = { jobs: Record<string, NycReportJob> };

const initialState: State = { jobs: {} };

// Finished jobs are only kept long enough for open screens to pick them up.
const FINISHED_TTL_MS = 24 * 60 * 60 * 1000;

const nycReportSlice = createSlice({
  name: 'nycReport',
  initialState,
  reducers: {
    jobStarted(
      state,
      action: PayloadAction<Omit<NycReportJob, 'status' | 'startedAt'>>,
    ) {
      state.jobs[action.payload.key] = {
        ...action.payload,
        status: 'IN_PROGRESS',
        startedAt: Date.now(),
      };
    },
    jobFinished(
      state,
      action: PayloadAction<{
        key: string;
        searchId: string;
        status: 'SUCCESS' | 'FAILED';
        downloadLink?: string;
      }>,
    ) {
      const job = state.jobs[action.payload.key];
      // Ignore a late answer for a job that was replaced by a newer one.
      if (!job || job.searchId !== action.payload.searchId) {
        return;
      }
      job.status = action.payload.status;
      job.downloadLink = action.payload.downloadLink;
      job.finishedAt = Date.now();
    },
    pruneFinishedJobs(state) {
      const now = Date.now();
      for (const k of Object.keys(state.jobs)) {
        const j = state.jobs[k];
        if (j.finishedAt && now - j.finishedAt > FINISHED_TTL_MS) {
          delete state.jobs[k];
        }
      }
    },
  },
  // A different user must not inherit someone else's pending reports.
  extraReducers: builder => {
    builder.addMatcher(
      isAnyOf(logout, logoutThunk.fulfilled, logoutThunk.rejected),
      () => initialState,
    );
  },
});

export const { jobStarted, jobFinished, pruneFinishedJobs } =
  nycReportSlice.actions;

export const nycJobsSelector = (state: RootState) => state.nycReport.jobs;
export const nycJobSelector = (key: string) => (state: RootState) =>
  state.nycReport.jobs[key] as NycReportJob | undefined;

export default nycReportSlice.reducer;
