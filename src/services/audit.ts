import {store} from '../store';
import {createAuditLog} from '../api/userAdmin.api';

// Same entry the web's handleCreateAuditLog (utils/core.js) writes: the
// signed-in user, their first Cognito group as userType, and the detail
// object JSON-encoded. Never throws: an audit log is non-critical.
export const logAudit = (
  action: string,
  detail: Record<string, unknown>,
  isAgent?: boolean,
) => {
  const user: any = store.getState()?.user?.user;
  if (!user?.sub) {
    return;
  }
  const userType = String(user.groups?.[0] || user.role || '');
  createAuditLog({
    userId: user.sub,
    email: user.email ?? '',
    log_action: action,
    detail: JSON.stringify(detail),
    isAgent: isAgent ?? userType.toLowerCase() === 'agent',
    userType,
  }).catch(() => {});
};
