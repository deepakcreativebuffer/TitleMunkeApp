import api from './api';
import { APP_ENV, ENV } from '../static';

// Admin LLM governance: the same endpoints and payloads as the web's
// `common/other-setting.jsx` (promptApiClient on VITE_ADMIN_LLM_BASE_URL).
// The shared `api` client adds the Cognito Bearer + X-Access-Token headers the
// web interceptor adds, refreshes on 401 and unwraps `response.data`, so every
// call resolves to the web's `res.data` ({success, data, message, error}).

const BASE = ENV.adminLlmBaseUrl.replace(/\/+$/, '');
const TIMEOUT = 20000;
const url = (path: string) => `${BASE}/${path.replace(/^\/+/, '')}`;

type Res<T = any> = {
  success?: boolean;
  data?: T;
  message?: string;
  error?: string;
  detail?: string;
};

const get = <T = any>(path: string, params?: Record<string, unknown>) =>
  api.get(url(path), { params, timeout: TIMEOUT }) as unknown as Promise<
    Res<T>
  >;
const post = <T = any>(path: string, body?: unknown) =>
  api.post(url(path), body ?? {}, { timeout: TIMEOUT }) as unknown as Promise<
    Res<T>
  >;
const put = <T = any>(path: string, body?: unknown) =>
  api.put(url(path), body ?? {}, { timeout: TIMEOUT }) as unknown as Promise<
    Res<T>
  >;
const del = <T = any>(path: string, params?: Record<string, unknown>) =>
  api.delete(url(path), { params, timeout: TIMEOUT }) as unknown as Promise<
    Res<T>
  >;

/* ------------------------------- Constants ------------------------------- */

export const PLATFORMS = {
  CHATBOT_PA: 'chatbot-pennsylvania',
  CHATBOT_NYC: 'chatbot-nyc',
  SAGEMAKER_OCR: 'sagemaker-scraper-prompt',
} as const;
export type PromptPlatform = (typeof PLATFORMS)[keyof typeof PLATFORMS];

export const CHATBOT_FILE_KEYS = {
  pennsylvania: 'prompts/chatbot/pennsylvania/system_prompt.txt',
  new_york: 'prompts/chatbot/nyc/system_prompt.txt',
} as const;

export const OUTPUT_LENGTH_MIN = 200;
export const OUTPUT_LENGTH_MAX = 400;
export const HISTORY_MIN = 3;
export const HISTORY_MAX = 5;

/* --------------------------------- Types --------------------------------- */

export type LlmModel = {
  id?: number | string;
  model_name: string;
  display_name?: string;
  input_price_per_million?: number | string | null;
  output_price_per_million?: number | string | null;
  input_cost_per_1m?: number | string | null;
  output_cost_per_1m?: number | string | null;
  is_manual_override?: boolean;
  has_source_discrepancy?: boolean;
  source_prices?: Record<string, any> | null;
  price_source?: string;
  price_updated_at?: string;
};

export type LlmProvider = {
  provider_id: number;
  provider_name: string;
  slug?: string;
  url?: string;
  models?: LlmModel[];
};

export type PromptItem = {
  file_key: string;
  active_prompt?: string;
  master_prompt?: string;
  is_modified?: boolean;
};

export type PromptUpdate = {
  file_key: string;
  content: string;
  prompt_platform: string;
};

/* --------------------------------- Models -------------------------------- */

export const getModelsHierarchy = () => get<LlmProvider[]>('/models_hierarchy');

// Saved model for `chatbot` / `ocr`. Response data may be an object or an
// array whose [0].data holds the record (same parsing as the web).
export const getSavedLlm = async (
  userType: 'chatbot' | 'ocr',
): Promise<{ llm_name?: string; platform?: string } | null> => {
  const res: any = await get('/get_llm_by_admin', { userType });
  if (!res) {
    return null;
  }
  return (Array.isArray(res) ? res[0]?.data : res?.data) ?? null;
};

export const saveLlm = (
  adminId: string,
  llmName: string,
  userType: 'chatbot' | 'ocr',
) =>
  post('/save_llm_by_admin', {
    admin_id: adminId,
    llm_name: llmName,
    userType,
  });

export const syncModelPricing = () =>
  post<{
    updated_count?: number;
    preserved_manual_count?: number;
    discrepancy_count?: number;
  }>('/models/sync-pricing', { action: 'sync_model_pricing' });

export const overrideModelPricing = (
  model: LlmModel,
  inputPrice: number,
  outputPrice: number,
) =>
  put('/models/pricing', {
    ...(model.id ? { model_id: model.id } : {}),
    model_name: model.model_name,
    input_price_per_million: inputPrice,
    output_price_per_million: outputPrice,
  });

export const clearModelPricingOverride = (model: LlmModel) =>
  put('/models/pricing', {
    ...(model.id ? { model_id: model.id } : {}),
    model_name: model.model_name,
    clear_override: true,
  });

/* ---------------------------- Context settings --------------------------- */

// The web reads/writes these for the PA chatbot platform only.
export const getContextSettings = () =>
  get<{
    context_window_tokens?: number;
    context_output_tokens?: number;
    context_window?: number;
    conversation_history_limit?: number;
    conversation_history?: number;
  }>('/context_settings', { prompt_platform: PLATFORMS.CHATBOT_PA });

export const saveContextSettings = (
  adminId: string,
  contextWindowTokens: number,
  historyLimit: number,
) =>
  put('/context_settings', {
    prompt_platform: PLATFORMS.CHATBOT_PA,
    context_window_tokens: contextWindowTokens,
    conversation_history_limit: historyLimit,
    admin_id: adminId,
  });

/* --------------------------------- Prompts ------------------------------- */

export const getPrompts = (platform: PromptPlatform) =>
  get<PromptItem[]>('/prompts', { prompt_platform: platform });

export const savePrompts = (adminId: string, prompts: PromptUpdate[]) =>
  put('/prompt', { admin_id: adminId, prompts });

export const resetPrompt = (
  adminId: string,
  fileKey: string,
  platform: PromptPlatform,
) =>
  post<PromptItem>('/prompt?action=reset_prompt', {
    action: 'reset_prompt',
    file_key: fileKey,
    prompt_platform: platform,
    admin_id: adminId,
  });

export const resetAllPrompts = (adminId: string, platform: PromptPlatform) =>
  post('/prompt?action=reset_prompt', {
    action: 'reset_prompt',
    reset_all: true,
    prompt_platform: platform,
    admin_id: adminId,
  });

/* ---------------------------------- Usage -------------------------------- */

export type ProviderUsage = {
  provider?: string;
  provider_slug?: string;
  provider_name?: string;
  total_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
  total_cost_usd?: number;
  percentage?: number;
  [k: string]: any;
};

const isoDay = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// Usage for the calendar month containing `monthStart`.
// The web sends `production` on titlemunke.com and `staging` elsewhere.
export const getMonthlyUsage = async (
  monthStart: Date,
): Promise<ProviderUsage[]> => {
  const start = new Date(monthStart.getFullYear(), monthStart.getMonth(), 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  const res = await get<{ by_provider?: ProviderUsage[] }>('costing/summary', {
    start_date: isoDay(start),
    end_date: isoDay(end),
    environment: APP_ENV === 'production' ? 'production' : 'staging',
  });
  return res?.success && Array.isArray(res?.data?.by_provider)
    ? res.data!.by_provider!
    : [];
};

/* --------------------------------- Budgets ------------------------------- */

export const getProviderBudgets = async (): Promise<any[]> => {
  const res = await get<{ providers?: any[] }>('/budgets', {
    environment: 'all',
    include_inactive: false,
  });
  return res?.success && Array.isArray(res?.data?.providers)
    ? res.data!.providers!
    : [];
};

export const getProviderBudget = (provider: {
  provider_slug?: string;
  provider_id?: number | string;
}) =>
  get('/budgets', {
    ...(provider.provider_slug
      ? { provider_slug: provider.provider_slug }
      : { provider_id: provider.provider_id }),
    environment: 'all',
  });

export type BudgetPayload = {
  budget_id?: number | string;
  provider_slug?: string;
  provider_id?: number | string;
  monthly_budget_usd: number;
  start_date: string;
  end_date: string;
};

export const createBudget = (payload: BudgetPayload) =>
  post('/budgets', payload);
export const updateBudget = (payload: BudgetPayload) =>
  put('/budgets', payload);
export const deleteBudget = (
  params: { budget_id: number | string } | { provider_slug: string },
) => del('/budgets', params);

/* ------------------------- Governance audit logs ------------------------- */
// Admin → Audit Logs → "AI Governance" tab. Web: service/aiGovernanceLogs.js
// (GET /governance/logs, page-number paging).

export const GOVERNANCE_ACTIONS = [
  'Added',
  'Updated',
  'Reset',
  'Deleted',
  'Fallback',
  'Blocked',
] as const;

export const GOVERNANCE_MODULES = [
  'Model Selection',
  'AI Instructions',
  'Reply Length & Memory',
  'Provider Quota',
  'Model Fallback',
] as const;

export const GOVERNANCE_ENVIRONMENTS = [
  'all',
  'Staging',
  'Production',
] as const;

export type GovernanceLog = {
  id?: string;
  actionType?: string;
  module?: string;
  resource?: string;
  region?: string;
  environment?: string;
  summary?: string;
  email?: string;
  createdAt?: string;
  metadata?: {
    reasonCategory?: string;
    searchId?: string;
    errorSummary?: string;
    [k: string]: unknown;
  };
};

export const listGovernanceLogs = async ({
  page = 1,
  limit = 10,
  action = 'ALL',
  module = 'ALL',
  environment = 'all',
  search = '',
}: {
  page?: number;
  limit?: number;
  action?: string;
  module?: string;
  environment?: string;
  search?: string;
} = {}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const q = String(search || '').trim();
  const res: any = await get('/governance/logs', {
    page: safePage,
    limit: safeLimit,
    action: action || 'ALL',
    module: module || 'ALL',
    environment: environment || 'all',
    ...(q ? { search: q } : {}),
  });
  if (res?.success === false) {
    throw new Error(res?.error || 'Failed to fetch AI governance logs.');
  }
  const payload = res?.data || res || {};
  const items: GovernanceLog[] = Array.isArray(payload.items)
    ? payload.items
    : [];
  const totalCount = Number(payload.totalCount ?? items.length) || 0;
  const pageSize = Number(payload.pageSize ?? safeLimit) || safeLimit;
  const totalPages = Math.max(
    1,
    Number(payload.totalPages ?? Math.ceil(totalCount / pageSize)) || 1,
  );
  return {
    items,
    totalCount,
    page: Number(payload.page ?? safePage) || safePage,
    totalPages,
  };
};
