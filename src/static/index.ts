// App constants. Environment-specific values (URLs, ids, keys) come from
// src/config/env.ts, the app's counterpart of the web's `.env`.
import { ENV } from '../config/env';

export { APP_ENV, ENV } from '../config/env';

export const API_BASE_URL = ENV.apiBaseUrl;

export const ENDPOINTS = {
  login: '/login',
};

// Address-lookup service that resolves a typed address to its
// { matched_address, pin_and_parnum, tax_assessment } (web's VITE_ADDRESS_LOOKUP_API_URL).
export const ADDRESS_LOOKUP_API_URL = ENV.addressLookupApiUrl;

// Google Maps key (web's VITE_GOOGLE_MAPS_API_KEY): geocoding / static maps.
export const GOOGLE_MAPS_API_KEY = ENV.googleMapsApiKey;

// AI chatbot "Munke Assist": same endpoints as the web.
// PA = web's VITE_CHAT_API_URL, NY = chat.js chatApiNY.
export const CHAT_API_URL_PA = `${ENV.chatbotBaseUrl}/pennsylvania/`;
export const CHAT_API_URL_NY = `${ENV.chatbotBaseUrl}/ask`;

// Realtime messaging WebSocket (titlemunke-websocket-<stage>). The Cognito ID
// token is appended as ?token=<idToken> on connect (see websocketAuthorizer).
export const WEBSOCKET_URL = ENV.websocketUrl;

// Bulk agent/broker upload template (web: VITE_BULK_UPLOAD_TEMPLATE_URL).
// Lives in the private doc bucket, so it is fetched through a signed URL.
export const BULK_UPLOAD_TEMPLATE_URL = ENV.bulkUploadTemplateUrl;

// Public legal pages.
export const PRIVACY_POLICY_URL = `${ENV.websiteUrl}/privacy-policy`;
export const TERMS_URL = `${ENV.websiteUrl}/terms-and-conditions`;
