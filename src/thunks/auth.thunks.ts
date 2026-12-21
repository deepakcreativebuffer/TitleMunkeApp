import { createAsyncThunk } from '@reduxjs/toolkit';
import axios from 'axios';
import { loginRequest } from '../api';
import { activateInvitedUser, updateUserStatus } from '../api/auth.api';
import { createAuditLog, getUserProfile } from '../api/userAdmin.api';
import { setProfileImage } from '../slices/user.slice';
import {
  cognitoCompleteNewPassword,
  cognitoGlobalSignOut,
  cognitoPasswordAuth,
} from '../api/cognito';
import { unregisterFcmToken } from '../services/fcm';
import { disconnectMessagingSocket } from '../services/messaging.ws';
import { LiveActivity } from '../native/LiveActivity';
import { LoginRequest, LoginResponse } from '../types';
import { RootState } from '../store/rootReducer';
import { decodeJwt } from '../utils';

// Why a login attempt didn't produce a session (backend /login lockout rules
// + Cognito states), so the Login screen can show the right step.
export type LoginFailureKind =
  | 'error' //            wrong credentials / other error (banner)
  | 'warning' //          4th failed attempt: last try before a 15-min lock
  | 'soft_lock' //        5th failed attempt: locked for `remainingSeconds`
  | 'hard_lock' //        10+ failed attempts: unlock with emailed code
  | 'not_confirmed' //    e-mail never confirmed: resend + verify code
  | 'new_password'; //    invited user must set a password (Cognito challenge)

export type LoginFailure = {
  kind: LoginFailureKind;
  message: string;
  email: string;
  remainingSeconds?: number;
  session?: string; // Cognito challenge session (new_password)
};

// "4th failed: This is your last attempt…" → "This is your last attempt…"
const cleanLockMessage = (m?: string) =>
  (m ?? '').replace(/^\s*\d+(st|nd|rd|th)\s+failed:\s*/i, '').trim();

const classifyLoginError = (err: unknown, email: string): LoginFailure => {
  if (axios.isAxiosError(err)) {
    const d: any = err.response?.data ?? {};
    const message: string = d.message || '';
    if (d.isHardLocked) {
      return { kind: 'hard_lock', email, message: 'Your account is locked.' };
    }
    // Web also treats a bare "Account locked" message as the 15-min lock.
    if (
      d.isSoftLocked ||
      d.remainingSeconds ||
      /^account locked\b/i.test(message)
    ) {
      return {
        kind: 'soft_lock',
        email,
        remainingSeconds: Number(d.remainingSeconds) || 900,
        message:
          'Account locked for 15 minutes due to multiple failed attempts.',
      };
    }
    if (/not confirmed/i.test(message)) {
      return { kind: 'not_confirmed', email, message };
    }
    if (Number(d.attempts) === 4) {
      return {
        kind: 'warning',
        email,
        message:
          cleanLockMessage(message) ||
          'This is your last attempt before account lock!',
      };
    }
    if (err.code === 'ECONNABORTED') {
      return {
        kind: 'error',
        email,
        message: 'Request timed out. Check your connection.',
      };
    }
    return {
      kind: 'error',
      email,
      message:
        cleanLockMessage(message) ||
        err.message ||
        'Unable to log in. Please try again.',
    };
  }
  return {
    kind: 'error',
    email,
    message: (err as any)?.message || 'Unable to log in. Please try again.',
  };
};

// Web Login: only these Cognito groups may enter; anyone else (e.g. the
// `individual` group, which has no portal) gets the web's error.
const APP_GROUPS = ['admin', 'agent', 'broker', 'organisation'];
const NO_GROUP_MESSAGE =
  'User groups not available in the response. Please try again.';
const hasAppGroup = (idToken?: string): boolean => {
  const groups =
    decodeJwt<{ 'cognito:groups'?: string[] }>(idToken)?.['cognito:groups'] ??
    [];
  return groups.some(g => APP_GROUPS.includes(g));
};

export const loginThunk = createAsyncThunk<
  LoginResponse,
  LoginRequest,
  { rejectValue: LoginFailure }
>('user/login', async (payload, { rejectWithValue }) => {
  const email = payload.email.trim();
  let res: LoginResponse;
  try {
    // Backend /login enforces the lockout rules, then signs in with Cognito.
    res = await loginRequest({ email, password: payload.password });
  } catch (err) {
    return rejectWithValue(classifyLoginError(err, email));
  }
  if (res?.data?.IdToken) {
    if (!hasAppGroup(res.data.IdToken)) {
      return rejectWithValue({
        kind: 'error',
        email,
        message: NO_GROUP_MESSAGE,
      });
    }
    return res;
  }
  // /login succeeded without tokens → Cognito returned a challenge. Ask
  // Cognito directly to get it (and its session).
  try {
    const auth = await cognitoPasswordAuth(email, payload.password);
    if (auth.ChallengeName === 'NEW_PASSWORD_REQUIRED' && auth.Session) {
      return rejectWithValue({
        kind: 'new_password',
        email,
        session: auth.Session,
        message: 'Please set a new password to finish signing in.',
      });
    }
    if (auth.AuthenticationResult?.IdToken) {
      if (!hasAppGroup(auth.AuthenticationResult.IdToken)) {
        return rejectWithValue({
          kind: 'error',
          email,
          message: NO_GROUP_MESSAGE,
        });
      }
      return { success: true, data: auth.AuthenticationResult };
    }
  } catch (err) {
    return rejectWithValue(classifyLoginError(err, email));
  }
  return rejectWithValue({
    kind: 'error',
    email,
    message:
      'This sign-in needs a step the app does not support yet. Please log in on the web.',
  });
});

// Finish an invited user's first sign-in with their new password
// (web ResetPassword → confirmSignIn). Fulfils like loginThunk.
export const completeNewPasswordThunk = createAsyncThunk<
  LoginResponse,
  { email: string; session: string; newPassword: string },
  { rejectValue: string }
>(
  'user/completeNewPassword',
  async ({ email, session, newPassword }, { rejectWithValue }) => {
    try {
      const data = await cognitoCompleteNewPassword(
        email,
        session,
        newPassword,
      );
      if (!hasAppGroup((data as any)?.IdToken)) {
        return rejectWithValue(NO_GROUP_MESSAGE);
      }
      return { success: true, data };
    } catch (err: any) {
      const msg: string = err?.message || 'Could not set the password.';
      // Challenge sessions expire after a few minutes.
      return rejectWithValue(
        /session|expired/i.test(msg)
          ? 'This step timed out. Please log in again with your temporary password.'
          : msg,
      );
    }
  },
);

// Same follow-ups the web runs after a successful sign-in. Best-effort: never
// blocks entering the app. `firstLogin` = invited user who just set a password.
export const postLoginThunk = createAsyncThunk<
  void,
  { firstLogin?: boolean } | void,
  { state: RootState }
>('user/postLogin', async (arg, { getState }) => {
  const user = getState().user.user;
  const userId = user?.sub;
  if (!userId) {
    return;
  }
  const userType = String(user?.groups?.[0] || user?.role || '');
  const isAgent = userType === 'agent';
  const audit = (log_action: string, detail: string) =>
    createAuditLog({
      userId,
      email: user?.email ?? '',
      log_action,
      detail: JSON.stringify({ detail }),
      isAgent,
      userType,
    }).catch(() => {});
  if (arg && arg.firstLogin) {
    // Web ResetPassword: only invited agents / brokers get the "Account"
    // audit entry and the ACTIVE status; other roles just enter the app.
    if (userType === 'agent' || userType === 'broker') {
      await audit('Account', `${userType} account created successfully`);
      await activateInvitedUser(userType, userId).catch(() => {});
    }
    return;
  }
  await audit('login', `${userType} logged in successfully`);
  await updateUserStatus(userId, userType).catch(() => {});
});

// Fetch the current user's profile photo (freshly-signed URL + stable S3 key)
// and store it so every avatar (header, settings, edit profile) can show it.
// Best-effort: a failure just leaves the initials avatar in place.
export const refreshProfileImageThunk = createAsyncThunk<
  void,
  void,
  { state: RootState }
>('user/refreshProfileImage', async (_, { getState, dispatch }) => {
  const sub = getState().user.user?.sub;
  if (!sub) {
    return;
  }
  try {
    // Same source as the web profile: GET /get-user-profile. It returns only
    // the signed URL, so the stable cache key is the URL's S3 object path.
    const res = await getUserProfile();
    const url = res?.data?.profileImageUrl || null;
    const key = url
      ? decodeURIComponent(url.split('?')[0].replace(/^https?:\/\/[^/]+\//, ''))
      : null;
    dispatch(setProfileImage({ url, key }));
  } catch {
    /* non-critical — keep whatever is already shown */
  }
});

// Logout: write the audit log ("<role> logged out successfully"), revoke the
// Cognito session, then let the slices reset their state on `fulfilled`.
// Each side-effect is best-effort so logout always completes locally.
export const logoutThunk = createAsyncThunk<void, void, { state: RootState }>(
  'user/logout',
  async (_, { getState }) => {
    const { user, accessToken } = getState().user;
    const userType = user?.groups?.[0] || user?.role || 'broker';
    // Deregister this device's push token while we're still authenticated, so
    // the backend stops pushing to it. Best-effort; never blocks logout.
    await unregisterFcmToken();
    // Clear any on-screen Live Activity (lock screen / Dynamic Island).
    void LiveActivity.endAll();
    // Close the messaging socket and clear its state.
    disconnectMessagingSocket();
    try {
      if (user?.sub) {
        await createAuditLog({
          userId: user.sub,
          email: user.email ?? '',
          log_action: 'logout',
          detail: `${userType} logged out successfully`,
          isAgent: userType === 'agent',
          userType,
        });
      }
    } catch {
      /* audit log is non-critical */
    }
    if (accessToken) {
      await cognitoGlobalSignOut(accessToken);
    }
  },
);
