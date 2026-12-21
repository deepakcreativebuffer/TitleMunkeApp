import {createSlice, isAnyOf, PayloadAction} from '@reduxjs/toolkit';
import {RootState} from '../store/rootReducer';
import {loginThunk, logoutThunk, completeNewPasswordThunk} from '../thunks';
import {AuthUser, IdTokenClaims, LoginResponse} from '../types';
import {decodeJwt} from '../utils';

type Status = 'idle' | 'loading' | 'succeeded' | 'failed';

interface UserState {
  user: AuthUser | null;
  token: string | null; // bearer token used for API authorization
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null; // epoch ms
  clientId: string | null; // Cognito app client id (for token refresh)
  isAuthenticated: boolean;
  status: Status;
  error: string | null;
  // Signed URL for the current user's profile photo (rotates ~9h) and the
  // stable S3 key used to cache the image to disk across URL rotations.
  profileImageUrl: string | null;
  profileImageKey: string | null;
}

const initialState: UserState = {
  user: null,
  token: null,
  accessToken: null,
  refreshToken: null,
  expiresAt: null,
  clientId: null,
  isAuthenticated: false,
  status: 'idle',
  error: null,
  profileImageUrl: null,
  profileImageKey: null,
};

// Build the user profile from the Cognito ID-token claims.
const userFromIdToken = (idToken?: string): AuthUser | null => {
  const claims = decodeJwt<IdTokenClaims>(idToken);
  if (!claims) {
    return null;
  }
  return {
    sub: claims.sub,
    email: claims.email,
    name: claims.name,
    role: claims['cognito:roles']?.[0],
    groups: claims['cognito:groups'],
    phoneNumber: claims['custom:phoneNumber'],
  };
};

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUserToken: (state, action: PayloadAction<string>) => {
      state.token = action.payload;
    },
    setUser: (state, action: PayloadAction<AuthUser>) => {
      state.user = action.payload;
    },
    // Current user's profile photo (signed URL + stable S3 cache key).
    setProfileImage: (
      state,
      action: PayloadAction<{url: string | null; key: string | null}>,
    ) => {
      state.profileImageUrl = action.payload.url;
      state.profileImageKey = action.payload.key;
    },
    clearAuthError: state => {
      state.error = null;
    },
    // Applied after a silent Cognito token refresh.
    tokensRefreshed: (
      state,
      action: PayloadAction<{
        idToken: string;
        accessToken?: string | null;
        expiresIn?: number;
      }>,
    ) => {
      state.token = action.payload.idToken;
      if (action.payload.accessToken) {
        state.accessToken = action.payload.accessToken;
      }
      state.expiresAt = action.payload.expiresIn
        ? Date.now() + action.payload.expiresIn * 1000
        : state.expiresAt;
    },
    logout: () => initialState,
  },
  extraReducers: builder => {
    builder
      .addCase(loginThunk.pending, state => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loginThunk.rejected, (state, action) => {
        state.status = 'failed';
        state.isAuthenticated = false;
        // Lock / verify / new-password steps have their own UI on the Login
        // screen; only plain errors go to the banner.
        const p = action.payload;
        state.error =
          !p || p.kind === 'error'
            ? p?.message ?? 'Login failed. Please try again.'
            : null;
      })
      .addCase(completeNewPasswordThunk.pending, state => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(completeNewPasswordThunk.rejected, state => {
        // Error is shown inside the new-password sheet.
        state.status = 'failed';
      })
      // Always clear auth state when logout finishes (side-effects best-effort).
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.rejected, () => initialState)
      // Both a normal login and an invited user's first sign-in start a session.
      .addMatcher(
        isAnyOf(loginThunk.fulfilled, completeNewPasswordThunk.fulfilled),
        (state, action: PayloadAction<LoginResponse>) => {
          const tokens = action.payload?.data ?? {};
          // API Gateway Cognito authorizers expect the ID token as the
          // Authorization bearer; access token kept for resource calls.
          const idToken =
            tokens.IdToken ?? action.payload?.idToken ?? null;
          const accessToken =
            tokens.AccessToken ?? action.payload?.accessToken ?? null;

          state.token = idToken ?? accessToken;
          state.accessToken = accessToken;
          state.refreshToken = tokens.RefreshToken ?? null;
          state.expiresAt = tokens.ExpiresIn
            ? Date.now() + tokens.ExpiresIn * 1000
            : null;
          state.user =
            userFromIdToken(idToken ?? undefined) ??
            action.payload?.user ??
            null;
          // App client id for refreshing tokens later (from ID-token `aud`).
          const claims = decodeJwt<{aud?: string}>(idToken ?? undefined);
          state.clientId = claims?.aud ?? state.clientId;
          state.isAuthenticated = !!state.token;
          state.status = 'succeeded';
          state.error = null;
        },
      );
  },
});

export const {
  setUserToken,
  setUser,
  setProfileImage,
  clearAuthError,
  tokensRefreshed,
  logout,
} = userSlice.actions;

// Selectors
export const currentUserTokenSelector = (state: RootState) => state.user.token;
export const accessTokenSelector = (state: RootState) =>
  state.user.accessToken;
export const userProfileSelector = (state: RootState) => state.user.user;
export const profileImageUrlSelector = (state: RootState) =>
  state.user.profileImageUrl;
export const profileImageKeySelector = (state: RootState) =>
  state.user.profileImageKey;
export const isAuthenticatedSelector = (state: RootState) =>
  state.user.isAuthenticated;
export const authStatusSelector = (state: RootState) => state.user.status;
export const authErrorSelector = (state: RootState) => state.user.error;

// Normalised role of the signed-in user ('broker' | 'agent' | ...).
export const userRoleSelector = (state: RootState) =>
  (
    state.user.user?.groups?.[0] ||
    state.user.user?.role ||
    'broker'
  ).toLowerCase();

export default userSlice.reducer;
