import api from './api';
import {ENDPOINTS} from '../static';
import {LoginRequest, LoginResponse} from '../types';

// The response interceptor unwraps `response.data`, so the resolved value is
// the payload itself (cast accordingly).
export const loginRequest = async (
  payload: LoginRequest,
): Promise<LoginResponse> => {
  const data = await api.post(ENDPOINTS.login, payload);
  return data as unknown as LoginResponse;
};

// ---- Account lockout (web SubscriptionLogin) ----
// After 10 failed attempts the account is hard-locked; a 6-digit code is
// emailed by request-unlock and checked by verify-unlock.
export const requestUnlock = (email: string) =>
  api.post('/login/request-unlock', {email}) as unknown as Promise<{
    success?: boolean;
    message?: string;
  }>;

export const verifyUnlock = (email: string, code: string) =>
  api.post('/login/verify-unlock', {email, code}) as unknown as Promise<{
    success?: boolean;
    message?: string;
  }>;

// ---- Unconfirmed e-mail (web verify-email.jsx) ----
export const resendConfirmationCode = (email: string) =>
  api.post('/resend-confirmation-code', {emailOfUser: email});

export const confirmEmail = (email: string, code: string) =>
  api.post('/confirm-email', {code, emailOfUser: email});

// ---- Post-login hooks (web) ----
// Every login: PUT /update-user-status-common {userId, userType}.
export const updateUserStatus = (userId: string, userType: string) =>
  api.put('/update-user-status-common', {userId, userType});

// Invited user's first login (after setting a password): mark them ACTIVE
// (web ResetPassword: agents → update-agent-status, brokers → update-broker-status).
export const activateInvitedUser = (userType: string, userId: string) => {
  if (userType === 'agent') {
    return api.put('/update-agent-status', {
      status: 'ACTIVE',
      action: 'updateAgentStatus',
      agentId: userId,
    });
  }
  if (userType === 'broker') {
    return api.put('/update-broker-status', {brokerId: userId, status: 'ACTIVE'});
  }
  return Promise.resolve();
};
