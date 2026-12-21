import { store } from '../store';
import { userProfileSelector, userRoleSelector } from '../slices';
import {
  getAgentDetails,
  getBrokerDetails,
  getOrganisationDetails,
} from '../api/userAdmin.api';
import { isOrgRole } from '../utils';

// The signed-in user's own role record (web user context: brokerDetail /
// agentDetail / organisationDetail). One place for the plan limit, the
// chatbot ids and the NY chatbot index metadata, with the role spelling
// normalised ('organization' → 'organisation', the web/userType spelling).

export type RoleDetail = Record<string, any>;

export const normalizeRole = (role?: string): string =>
  isOrgRole(role) ? 'organisation' : String(role ?? '').toLowerCase();

// The endpoints return the record itself; tolerate a {data} wrapper.
const unwrap = (res: any): RoleDetail | null => {
  if (!res || typeof res !== 'object') {
    return null;
  }
  if (
    res.id !== undefined ||
    res.planType !== undefined ||
    res.searchCount !== undefined
  ) {
    return res;
  }
  return res.data && typeof res.data === 'object' ? res.data : res;
};

/** Fresh fetch for a role/user (null for admin / individual: no record). */
export const fetchRoleDetails = async (
  role: string,
  userId: string,
): Promise<RoleDetail | null> => {
  const r = normalizeRole(role);
  const req =
    r === 'broker'
      ? getBrokerDetails(userId)
      : r === 'agent'
      ? getAgentDetails(userId)
      : r === 'organisation'
      ? getOrganisationDetails(userId)
      : null;
  if (!req) {
    return null;
  }
  const detail = unwrap(await req);
  cache = { key: `${r}:${userId}`, promise: Promise.resolve(detail) };
  return detail;
};

let cache: { key: string; promise: Promise<RoleDetail | null> } | null = null;

const me = () => {
  const state = store.getState();
  return {
    role: normalizeRole(userRoleSelector(state)),
    userId: userProfileSelector(state)?.sub as string | undefined,
  };
};

/** The current user's record, fetched once per user (failures are retried). */
export const getMyRoleDetails = (opts?: {
  force?: boolean;
}): Promise<RoleDetail | null> => {
  const { role, userId } = me();
  if (!userId) {
    return Promise.resolve(null);
  }
  const key = `${role}:${userId}`;
  if (!opts?.force && cache?.key === key) {
    return cache.promise;
  }
  const promise = fetchRoleDetails(role, userId).catch(() => {
    if (cache?.key === key) {
      cache = null; // try again next time
    }
    return null;
  });
  cache = { key, promise };
  return promise;
};

/**
 * Chatbot identity (web AIChatBot handleSend): userType + the DB id
 * (`<role>Detail.user_db_id || .id`), falling back to the Cognito sub.
 */
export const getChatIdentity = async (): Promise<{
  userType: string;
  userId: string;
}> => {
  const { role, userId } = me();
  const d = await getMyRoleDetails();
  const dbId = d?.user_db_id ?? d?.id;
  return {
    userType: role,
    userId:
      dbId !== undefined && dbId !== null && dbId !== ''
        ? String(dbId)
        : userId ?? '',
  };
};

/**
 * `user_metadata` for the NY chatbot index when the details response has
 * none (web AdvancedPropertyDetails fallback).
 */
export const getIndexMetadata = async (): Promise<{
  org_id: string | null;
  broker_id: string | null;
  agent_id: string | null;
}> => {
  const { role } = me();
  const d = await getMyRoleDetails();
  return {
    org_id: role === 'organisation' ? d?.id ?? null : null,
    broker_id:
      role === 'broker'
        ? d?.id ?? null
        : role === 'agent'
        ? d?.brokerId ?? d?.broker_id ?? null
        : null,
    agent_id: role === 'agent' ? d?.id ?? null : null,
  };
};
