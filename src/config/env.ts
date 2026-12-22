// Environment configuration: the app's counterpart of the web's `.env`
// (VITE_* variables). Every backend URL / id the app talks to lives here, so
// switching stack is one line (APP_ENV) instead of edits across the code.
//
// Checked 2026-12-21 against the web's live `.env` (titlemunke.com): every
// value below is identical. The backend (TITLEMUNKE serverless) has a single
// deployed stack, which the live website uses; its WebSocket API is deployed
// under the `/staging` stage name, but it is that same live stack.
//
// APP_ENV also tells the AI Governance usage report which figures to show
// (`production` = the live site's, as on titlemunke.com).

export type AppEnv = 'staging' | 'production';

export type EnvConfig = {
  // Main REST API: users/admin + PA search + NYC search (`/api/*`, `/report/*`)
  // + signed URLs. Web: VITE_USERS_ADMIN_API_URL / VITE_USERS_ADMIN_DEV_API_URL
  // (advancedSearchService uses the same base).
  apiBaseUrl: string;
  // NYC dataset freshness / recipients. Web: VITE_NYC_DATASET_API_URL
  // (falls back to the main API base).
  nycDatasetApiUrl: string;
  // PA address → pin/parnum lookup. Web: VITE_ADDRESS_LOOKUP_API_URL.
  addressLookupApiUrl: string;
  // Munke Assist chatbot. Web: VITE_CHAT_API_URL (PA) + chat.js NY endpoint.
  chatbotBaseUrl: string;
  // Admin LLM governance (AI Governance screen). Web: VITE_ADMIN_LLM_BASE_URL.
  adminLlmBaseUrl: string;
  // Realtime messaging (app-only feature).
  websocketUrl: string;
  // Cognito. Web: VITE_AWS_USER_POOLS_ID / VITE_AWS_USER_POOLS_WEB_CLIENT_ID.
  cognitoRegion: string;
  cognitoUserPoolId: string;
  cognitoClientId: string;
  // Private document bucket (reports, bulk template). Objects need a signed URL.
  docBucketUrl: string;
  // Web: VITE_BULK_UPLOAD_TEMPLATE_URL.
  bulkUploadTemplateUrl: string;
  // Web: VITE_GOOGLE_MAPS_API_KEY.
  googleMapsApiKey: string;
  // Public website (legal pages).
  websiteUrl: string;
};

const MAIN_API = 'https://jdk8dyza99.execute-api.us-east-1.amazonaws.com';
const CHATBOT_API =
  'https://mphf9en34e.execute-api.us-east-1.amazonaws.com/Prod';
const DOC_BUCKET = 'https://title-search-storage.s3.us-east-1.amazonaws.com';

const staging: EnvConfig = {
  apiBaseUrl: MAIN_API,
  nycDatasetApiUrl: MAIN_API,
  addressLookupApiUrl:
    'https://iweevgyflmwhamvgraszfn2xp40wvqza.lambda-url.us-east-1.on.aws/',
  chatbotBaseUrl: `${CHATBOT_API}/chatbot`,
  adminLlmBaseUrl: `${CHATBOT_API}/admin/select-llm`,
  websocketUrl: 'wss://b6v3hk95me.execute-api.us-east-1.amazonaws.com/staging',
  cognitoRegion: 'us-east-1',
  cognitoUserPoolId: 'us-east-1_dWTgp3ixk',
  cognitoClientId: '39rcm9veqfhbm00j3ljbbpatsf',
  docBucketUrl: DOC_BUCKET,
  // Real spaces, not '+': /get-signed-url-for-object signs the key literally,
  // so "Bulk+Upload+Template.xlsx" is a 404 (the web's raw link is a 403).
  bulkUploadTemplateUrl: `${DOC_BUCKET}/Bulk Upload Template.xlsx`,
  googleMapsApiKey: 'AIzaSyAqRDjz2kI4-m76Rgb7uCVOtMAVgmZu_eE',
  websiteUrl: 'https://titlemunke.com',
};

// The live stack (same values as the website). If a separate staging stack is
// ever deployed, give `staging` its own values and switch APP_ENV for test
// builds.
const production: EnvConfig = {
  ...staging,
};

const ENVIRONMENTS: Record<AppEnv, EnvConfig> = { staging, production };

// The single switch.
export const APP_ENV: AppEnv = 'production';

export const ENV: EnvConfig = ENVIRONMENTS[APP_ENV];
