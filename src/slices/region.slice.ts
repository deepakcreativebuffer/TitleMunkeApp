import {createSlice, PayloadAction} from '@reduxjs/toolkit';
import type {RootState} from '../store/rootReducer';

// Search region (web: localStorage `search_region_is_ny`). Decides which
// backend the chatbot (and, later, search screens) talk to.
// Same default as the web (no saved choice → New York). A user's choice is
// persisted, so this only applies to a fresh install / first login.
export const DEFAULT_IS_NY = true;

export type Region = 'pa' | 'ny';

type RegionState = {isNY: boolean};

const initialState: RegionState = {isNY: DEFAULT_IS_NY};

const regionSlice = createSlice({
  name: 'region',
  initialState,
  reducers: {
    setRegion(state, action: PayloadAction<Region>) {
      state.isNY = action.payload === 'ny';
    },
  },
});

export const {setRegion} = regionSlice.actions;

export const isNYRegionSelector = (state: RootState) => state.region.isNY;
export const regionSelector = (state: RootState): Region =>
  state.region.isNY ? 'ny' : 'pa';

export default regionSlice.reducer;
