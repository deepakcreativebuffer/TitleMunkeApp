import axios from 'axios';
import {API_BASE_URL, ENV} from '../static';

const COGNITO_URL = `https://cognito-idp.${ENV.cognitoRegion}.amazonaws.com/`;
// App client id (same as the web's aws_user_pools_web_client_id) — needed for
// the logged-out forgot-password confirmation.
export const COGNITO_CLIENT_ID = ENV.cognitoClientId;

// Confirm a password reset with the emailed code (Cognito ConfirmForgotPassword).
export const cognitoConfirmForgotPassword = async (
  username: string,
  code: string,
  newPassword: string,
): Promise<void> => {
  await axios.post(
    COGNITO_URL,
    {
      ClientId: COGNITO_CLIENT_ID,
      Username: username,
      ConfirmationCode: code,
      Password: newPassword,
    },
    {
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target':
          'AWSCognitoIdentityProviderService.ConfirmForgotPassword',
      },
      timeout: 20000,
    },
  );
};

export interface CognitoAuthResult {
  AccessToken?: string;
  IdToken?: string;
  ExpiresIn?: number;
  TokenType?: string;
}

// Silent refresh using the stored refresh token (Cognito InitiateAuth).
// Uses a bare axios call so it never goes through the app's interceptors.
export const refreshCognitoTokens = async (
  clientId: string,
  refreshToken: string,
): Promise<CognitoAuthResult | null> => {
  try {
    const res = await axios.post(
      COGNITO_URL,
      {
        AuthFlow: 'REFRESH_TOKEN_AUTH',
        ClientId: clientId,
        AuthParameters: {REFRESH_TOKEN: refreshToken},
      },
      {
        headers: {
          'Content-Type': 'application/x-amz-json-1.1',
          'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
        },
        timeout: 20000,
      },
    );
    return res.data?.AuthenticationResult ?? null;
  } catch {
    return null;
  }
};

const cognitoCall = async <T>(target: string, body: unknown): Promise<T> => {
  try {
    const res = await axios.post(COGNITO_URL, body, {
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
      },
      timeout: 20000,
    });
    return res.data as T;
  } catch (e: any) {
    // Cognito errors: {__type, message}
    throw new Error(e?.response?.data?.message || e?.message || 'Sign-in failed.');
  }
};

export interface CognitoInitiateResult {
  ChallengeName?: string;
  Session?: string;
  AuthenticationResult?: CognitoAuthResult & {RefreshToken?: string};
}

// USER_PASSWORD_AUTH sign-in, used only when the backend /login succeeds but
// returns no tokens: that means Cognito answered with a challenge (e.g. an
// invited user's NEW_PASSWORD_REQUIRED), which /login doesn't pass back.
export const cognitoPasswordAuth = (email: string, password: string) =>
  cognitoCall<CognitoInitiateResult>('InitiateAuth', {
    AuthFlow: 'USER_PASSWORD_AUTH',
    ClientId: COGNITO_CLIENT_ID,
    AuthParameters: {USERNAME: email, PASSWORD: password},
  });

// Answer NEW_PASSWORD_REQUIRED (web: Amplify confirmSignIn({challengeResponse})).
export const cognitoCompleteNewPassword = async (
  email: string,
  session: string,
  newPassword: string,
) => {
  const res = await cognitoCall<CognitoInitiateResult>('RespondToAuthChallenge', {
    ChallengeName: 'NEW_PASSWORD_REQUIRED',
    ClientId: COGNITO_CLIENT_ID,
    Session: session,
    ChallengeResponses: {USERNAME: email, NEW_PASSWORD: newPassword},
  });
  if (!res.AuthenticationResult?.IdToken) {
    throw new Error('Could not complete sign-in. Please log in again.');
  }
  return res.AuthenticationResult;
};

// Revoke the Cognito session server-side (best-effort).
export const cognitoGlobalSignOut = async (accessToken: string): Promise<void> => {
  try {
    await axios.post(
      COGNITO_URL,
      {AccessToken: accessToken},
      {
        headers: {
          'Content-Type': 'application/x-amz-json-1.1',
          'X-Amz-Target': 'AWSCognitoIdentityProviderService.GlobalSignOut',
        },
        timeout: 15000,
      },
    );
  } catch {
    /* token may already be invalid — ignore */
  }
};

// Exposed for clarity / potential reuse.
export const APP_API_BASE = API_BASE_URL;
