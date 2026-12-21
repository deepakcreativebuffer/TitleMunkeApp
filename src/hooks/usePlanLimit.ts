import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAppSelector } from '../store';
import {
  currentSearchSelector,
  userProfileSelector,
  userRoleSelector,
} from '../slices';
import { fetchRoleDetails } from '../services/roleDetails';

// Explore Plan search limit, same rules as the web:
//  - common/search.jsx: PA search is disabled once searchCount reaches the
//    plan limit (EXPLORE_PLAN = 1; paid plans unlimited).
//  - Modal/ExplorePlanLimitModal.jsx: "Search Limit Reached" shows on the
//    dashboard / search screens when planType is EXPLORE_PLAN and
//    searchCount >= 1 or isFirstSearchDone.
// The plan comes from the role's own details (broker / agent / organisation);
// admins and individuals have none, so they are never limited.

export const EXPLORE_PLAN = 'EXPLORE_PLAN';
const EXPLORE_PLAN_SEARCHES = 1;

type RoleDetail = {
  planType?: string;
  searchCount?: number;
  isFirstSearchDone?: boolean;
};

// The web reads planType straight off the body; tolerate a {data} wrapper.
const pickDetail = (res: any): RoleDetail | null => {
  if (!res) {
    return null;
  }
  if (res.planType !== undefined || res.searchCount !== undefined) {
    return res;
  }
  return res.data ?? null;
};

export type PlanLimit = {
  planType: string | null;
  isExplorePlan: boolean;
  // Search entry disabled (web isSearchDisabled).
  searchDisabled: boolean;
  // Show the "Search Limit Reached" modal (web isSearchLimitReached).
  limitReached: boolean;
  refresh: () => void;
};

export const usePlanLimit = (): PlanLimit => {
  const role = useAppSelector(userRoleSelector);
  const userId = useAppSelector(userProfileSelector)?.sub;
  const searchStatus = useAppSelector(currentSearchSelector).status;
  const [detail, setDetail] = useState<RoleDetail | null>(null);
  const alive = useRef(true);

  const refresh = useCallback(() => {
    if (!userId) {
      setDetail(null);
      return;
    }
    // Admin / individual → null (no plan, never limited).
    fetchRoleDetails(role, userId)
      .then(res => alive.current && setDetail(pickDetail(res)))
      .catch(() => {
        /* keep the last known plan */
      });
  }, [role, userId]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Re-check whenever the screen is shown (web refetches role details) …
  useFocusEffect(refresh);

  // … and right after a search finishes, since that consumes the free search.
  const prevStatus = useRef(searchStatus);
  useEffect(() => {
    if (
      prevStatus.current === 'IN_PROGRESS' &&
      searchStatus !== 'IN_PROGRESS'
    ) {
      refresh();
    }
    prevStatus.current = searchStatus;
  }, [searchStatus, refresh]);

  const planType = detail?.planType ?? null;
  const isExplorePlan = planType === EXPLORE_PLAN;
  const used = Number(detail?.searchCount ?? 0);
  return {
    planType,
    isExplorePlan,
    searchDisabled: isExplorePlan && used >= EXPLORE_PLAN_SEARCHES,
    limitReached:
      isExplorePlan &&
      (used >= EXPLORE_PLAN_SEARCHES || detail?.isFirstSearchDone === true),
    refresh,
  };
};
