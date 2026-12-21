import api from './api';
import {CHAT_API_URL_NY, CHAT_API_URL_PA} from '../static';
import type {Region} from '../slices/region.slice';

// "Munke Assist" AI chatbot — same endpoints and payloads as the web
// (title-munke src/components/service/chat.js + common/AIChatBot.jsx).
// Requests go through the shared `api` client with an absolute URL, so they
// carry `Authorization: Bearer <idToken>` + `X-Access-Token` (web makeHeaders)
// and get the silent 401 token-refresh retry. The client unwraps `res.data`.

export interface ChatResponse {
  answer?: string;
  source_file_url?: string;
  [key: string]: unknown;
}

// Role → id key in the PA payload (web `userKeys`).
const PA_USER_KEYS: Record<string, string> = {
  individual: 'user_id',
  agent: 'agent_id',
  broker: 'broker_id',
  organisation: 'organisation_id',
  admin: 'admin_id',
};
// NY uses `org_id` for organisations (web `nyUserKeys`).
const NY_USER_KEYS: Record<string, string> = {
  ...PA_USER_KEYS,
  organisation: 'org_id',
};

// Answers can take a while (retrieval + LLM).
const CHAT_TIMEOUT = 60000;

/**
 * Ask the chatbot for the selected region.
 * - PA: POST /chatbot/pennsylvania/ {action:'query', question, <idKey>, userType, top_k:5}
 * - NY: POST /chatbot/ask          {question, <nyIdKey>}
 * `userId` is the user's DB id (`user_db_id || id` from their details),
 * falling back to the Cognito sub — same resolution as the web.
 */
export const askChatbot = (params: {
  region: Region;
  question: string;
  userType: string;
  userId: string;
}): Promise<ChatResponse> => {
  const {region, question, userType, userId} = params;
  if (region === 'ny') {
    const key = NY_USER_KEYS[userType] ?? 'user_id';
    return api.post(
      CHAT_API_URL_NY,
      {question, [key]: userId},
      {timeout: CHAT_TIMEOUT},
    ) as unknown as Promise<ChatResponse>;
  }
  const key = PA_USER_KEYS[userType] ?? 'user_id';
  return api.post(
    CHAT_API_URL_PA,
    {action: 'query', question, [key]: userId, userType, top_k: 5},
    {timeout: CHAT_TIMEOUT},
  ) as unknown as Promise<ChatResponse>;
};
