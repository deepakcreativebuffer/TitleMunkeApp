import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ImageBackground,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Share,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import { AppScreenProps } from '../../types';
import { useAppSelector } from '../../store';
import { userProfileSelector } from '../../slices';
import { notify } from '../../utils/notify';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  PLATFORMS,
  PromptPlatform,
  CHATBOT_FILE_KEYS,
  OUTPUT_LENGTH_MIN,
  OUTPUT_LENGTH_MAX,
  HISTORY_MIN,
  HISTORY_MAX,
  LlmModel,
  LlmProvider,
  PromptItem,
  PromptUpdate,
  ProviderUsage,
  getModelsHierarchy,
  getSavedLlm,
  saveLlm,
  syncModelPricing,
  overrideModelPricing,
  clearModelPricingOverride,
  getContextSettings,
  saveContextSettings,
  getPrompts,
  savePrompts,
  resetPrompt,
  resetAllPrompts,
  getMonthlyUsage,
  getProviderBudgets,
  getProviderBudget,
  createBudget,
  updateBudget,
  deleteBudget,
} from '../../api/adminLlm.api';

const gridBg = require('../../assets/images/grid-bg.png');
const icChevron = require('../../assets/images/ic-chevron.png');
const icSearch = require('../../assets/images/ic-search.png');
const icEdit = require('../../assets/images/ic-edit.png');
const icTrash = require('../../assets/images/ic-trash.png');
const icLock = require('../../assets/images/ic-lock.png');

/* ------------------------------------------------------------------------ */
/* Helpers (ported from the web's other-setting.jsx)                         */
/* ------------------------------------------------------------------------ */

const PROMPT_TITLE_MAP: Record<string, string> = {
  'prompts/chatbot/pennsylvania/system_prompt.txt':
    'Pennsylvania Chat Assistant Instructions',
  'prompts/chatbot/nyc/system_prompt.txt':
    'New York Chat Assistant Instructions',
  'prompts/verification_of_doc_identifier_extraction.txt':
    'Verify Document Type',
  'prompts/extraction_of_additional_doc_identifiers.txt':
    'Extract Additional Document Numbers',
  'prompts/covenants/first_step.txt': 'Covenants & Restrictions - Step 1',
  'prompts/covenants/second_step.txt': 'Covenants & Restrictions - Step 2',
  'prompts/easements/first_step.txt': 'Easements & Rights-of-Way - Step 1',
  'prompts/easements/second_step.txt': 'Easements & Rights-of-Way - Step 2',
  'prompts/generic_flow/first_step/current_ownership.txt':
    'Current Ownership Details - Step 1',
  'prompts/generic_flow/first_step/generic_extraction.txt':
    'General Document Details - Step 1',
  'prompts/generic_flow/first_step/miscellaneous.txt':
    'Other Document Notes - Step 1',
  'prompts/generic_flow/second_step/miscellaneous.txt':
    'Other Document Notes - Step 2',
  'prompts/generic_flow/second_step/property_information_and_current_ownership.txt':
    'Property & Ownership Summary - Step 2',
  'prompts/judgements/first_step.txt': 'Court Judgements & Decrees - Step 1',
  'prompts/judgements/second_step.txt': 'Court Judgements & Decrees - Step 2',
  'prompts/legal_description/first_step.txt':
    'Legal Boundary Description - Step 1',
  'prompts/legal_description/second_step.txt':
    'Legal Boundary Description - Step 2',
  'prompts/liens/first_step.txt': 'Tax, City & Mechanics Liens - Step 1',
  'prompts/liens/second_step.txt': 'Tax, City & Mechanics Liens - Step 2',
  'prompts/mortgage_information/first_step.txt':
    'Mortgages & Deeds of Trust - Step 1',
  'prompts/mortgage_information/second_step.txt':
    'Mortgage Details & Assignments - Step 2',
  'prompts/mortgage_information/third_step.txt':
    'Mortgage Payoff & Release - Step 3',
};

const getPromptTitle = (fileKey: string) => {
  if (PROMPT_TITLE_MAP[fileKey]) {
    return PROMPT_TITLE_MAP[fileKey];
  }
  return fileKey
    .replace(/^prompts\//, '')
    .replace(/\.txt$/, '')
    .split(/[_\-/]+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
};

const getPromptCategory = (fileKey: string) => {
  const parts = fileKey.replace(/^prompts\//, '').split('/');
  if (parts.length > 1) {
    const folder = parts[0];
    switch (folder) {
      case 'covenants':
        return 'Covenants';
      case 'easements':
        return 'Easements';
      case 'generic_flow':
        return 'General Documents';
      case 'judgements':
        return 'Court Judgements';
      case 'legal_description':
        return 'Boundary Descriptions';
      case 'liens':
        return 'Liens';
      case 'mortgage_information':
        return 'Mortgages';
      case 'chatbot':
        return 'Chat Assistant';
      default:
        return folder.charAt(0).toUpperCase() + folder.slice(1);
    }
  }
  return 'Document Numbers';
};

// Which platform a prompt file belongs to.
const platformForKey = (fileKey: string): PromptPlatform =>
  fileKey === CHATBOT_FILE_KEYS.new_york || fileKey.includes('/chatbot/nyc/')
    ? PLATFORMS.CHATBOT_NYC
    : fileKey.includes('/chatbot/')
    ? PLATFORMS.CHATBOT_PA
    : PLATFORMS.SAGEMAKER_OCR;

const getProviderQuotaKey = (item: any) =>
  String(
    item?.provider_slug ||
      item?.provider ||
      item?.slug ||
      item?.provider_name ||
      '',
  )
    .trim()
    .toLowerCase();

const getProviderDisplayName = (item: any) =>
  item?.provider || item?.provider_name || item?.provider_slug || 'AI Provider';

const toDateInputValue = (d?: string) =>
  d ? String(d).split('T')[0].split(' ')[0] : '';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_MONTHS = MONTHS.map(m => m.slice(0, 3));

const formatQuotaDate = (d?: string) => {
  const clean = toDateInputValue(d);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return d || '';
  }
  return `${SHORT_MONTHS[parts[1] - 1]} ${parts[2]}, ${parts[0]}`;
};

const formatUpdatedAt = (iso?: string) => {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return '';
  }
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${
    h % 12 || 12
  }:${m} ${h < 12 ? 'AM' : 'PM'}`;
};

const withCommas = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fmtInt = (n: number) => withCommas(String(Math.round(Number(n) || 0)));
const fmtUsd = (n: number) => {
  const [i, f] = (Number(n) || 0).toFixed(2).split('.');
  return `$${withCommas(i)}.${f}`;
};
const formatTokenCost = (v: number | null) => {
  if (v === null || v === undefined || isNaN(v)) {
    return '—';
  }
  if (Number.isInteger(v)) {
    return `$${withCommas(String(v))}`;
  }
  const s = v.toFixed(4).replace(/0{1,2}$/, '');
  const [i, f] = s.split('.');
  return `$${withCommas(i)}.${f}`;
};

const getModelPricing = (m?: LlmModel | null) => {
  if (!m) {
    return null;
  }
  const num = (v: any) =>
    v !== undefined && v !== null && v !== '' && !isNaN(Number(v))
      ? Number(v)
      : null;
  const inputCost = num(m.input_price_per_million ?? m.input_cost_per_1m);
  const outputCost = num(m.output_price_per_million ?? m.output_cost_per_1m);
  if (inputCost === null && outputCost === null) {
    return null;
  }
  return { inputCost, outputCost };
};

const SOURCE_LABELS: [string, string][] = [
  ['litellm', 'LiteLLM'],
  ['openrouter', 'OpenRouter'],
  ['models_dev', 'models.dev'],
];

type ActiveBudget = {
  budgetId: number | string;
  budgetUsd: number;
  spentUsd: number;
  remainingUsd: number;
  usagePct: number;
  status: string;
  statusLabel: string;
  startDate: string;
  endDate: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

const extractActiveBudget = (r: any): ActiveBudget | null => {
  if (!r) {
    return null;
  }
  const status = String(r.status || '').toLowerCase();
  const isActive = r.is_active ?? r.budget_is_active;
  const budget = r.monthly_budget_usd;
  if (
    !r.budget_id ||
    status === 'removed' ||
    isActive === false ||
    budget === null ||
    budget === undefined
  ) {
    return null;
  }
  const budgetUsd = Number(budget);
  if (isNaN(budgetUsd) || budgetUsd <= 0) {
    return null;
  }
  const spentUsd = Number(r.spent_usd ?? r.budget_spent_usd ?? 0) || 0;
  const remainingUsd =
    r.remaining_usd !== undefined && r.remaining_usd !== null
      ? Number(r.remaining_usd)
      : Math.max(0, budgetUsd - spentUsd);
  const usagePct =
    r.usage_pct ??
    r.budget_usage_pct ??
    (budgetUsd > 0 ? (spentUsd / budgetUsd) * 100 : 0);
  return {
    budgetId: r.budget_id,
    budgetUsd,
    spentUsd,
    remainingUsd,
    usagePct: Number(usagePct) || 0,
    status: status || 'normal',
    statusLabel: r.status_label || 'Normal',
    startDate: toDateInputValue(r.start_date ?? r.budget_start_date),
    endDate: toDateInputValue(r.end_date ?? r.budget_end_date),
    inputTokens: Number(r.budget_input_tokens ?? r.input_tokens ?? 0) || 0,
    outputTokens: Number(r.budget_output_tokens ?? r.output_tokens ?? 0) || 0,
    totalTokens: Number(r.budget_total_tokens ?? r.total_tokens ?? 0) || 0,
  };
};

const STATUS_META: Record<string, { label: string; fg: string; bg: string }> = {
  near_limit: { label: 'Near limit', fg: '#92400E', bg: '#FFFBEB' },
  over: { label: 'Over', fg: '#BE123C', bg: '#FFF1F2' },
  expired: { label: 'Expired', fg: '#4B5563', bg: '#F3F4F6' },
  removed: { label: 'No Quota', fg: '#6B7280', bg: '#F9FAFB' },
  scheduled: { label: 'Scheduled', fg: '#1D4ED8', bg: '#EFF6FF' },
  normal: { label: 'Normal', fg: '#047857', bg: '#ECFDF5' },
};
const BAR_COLOR: Record<string, string> = {
  near_limit: '#F59E0B',
  over: '#F43F5E',
  expired: '#9CA3AF',
  removed: '#D1D5DB',
  scheduled: '#3B82F6',
};
const statusMeta = (status?: string, label?: string) => {
  const key = String(status || '').toLowerCase();
  const base = STATUS_META[key] ?? STATUS_META.normal;
  return {
    ...base,
    label: label || (STATUS_META[key] ? base.label : status || 'Normal'),
    bar: BAR_COLOR[key] ?? '#10B981',
  };
};

// Last three calendar months (current first), like the web's `threeMonths`.
const THREE_MONTHS = [0, 1, 2].map(i => {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
  return { label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, date: d };
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const errText = (e: any, fallback: string) =>
  e?.response?.data?.error ||
  e?.response?.data?.detail ||
  e?.response?.data?.message ||
  e?.message ||
  fallback;

type Section = 'models' | 'instructions' | 'settings' | 'usage';
const SECTIONS: { key: Section; label: string }[] = [
  { key: 'models', label: 'Models' },
  { key: 'instructions', label: 'Instructions' },
  { key: 'settings', label: 'Settings' },
  { key: 'usage', label: 'Usage' },
];

type Jurisdiction = 'pennsylvania' | 'new_york';

/* ------------------------------------------------------------------------ */
/* Screen                                                                    */
/* ------------------------------------------------------------------------ */

export const AiGovernanceScreen = ({
  navigation,
}: AppScreenProps<'AiGovernance'>) => {
  const insets = useSafeAreaInsets();
  const profile = useAppSelector(userProfileSelector);
  const adminId = profile?.sub ?? '';

  const [section, setSection] = useState<Section>('models');
  const [initialLoading, setInitialLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Models
  const [providers, setProviders] = useState<LlmProvider[]>([]);
  const [chatProviderId, setChatProviderId] = useState<number | null>(null);
  const [chatModel, setChatModel] = useState('');
  const [ocrProviderId, setOcrProviderId] = useState<number | null>(null);
  const [ocrModel, setOcrModel] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [pricingTarget, setPricingTarget] = useState<LlmModel | null>(null);
  const [inPrice, setInPrice] = useState('');
  const [outPrice, setOutPrice] = useState('');
  const [priceError, setPriceError] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);

  // Context settings
  const [contextWindow, setContextWindow] = useState(`${OUTPUT_LENGTH_MAX}`);
  const [historyLimit, setHistoryLimit] = useState(`${HISTORY_MAX}`);

  // Prompts
  const [prompts, setPrompts] = useState<Record<PromptPlatform, PromptItem[]>>({
    [PLATFORMS.CHATBOT_PA]: [],
    [PLATFORMS.CHATBOT_NYC]: [],
    [PLATFORMS.SAGEMAKER_OCR]: [],
  });
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [promptTab, setPromptTab] = useState<'chatbot' | 'ocr'>('chatbot');
  const [jurisdiction, setJurisdiction] =
    useState<Jurisdiction>('pennsylvania');
  const [ocrCategory, setOcrCategory] = useState('All');
  const [ocrQuery, setOcrQuery] = useState('');
  const [editorKey, setEditorKey] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<string | 'ALL' | null>(null);
  const [resetting, setResetting] = useState(false);

  // Usage & budgets
  // Web: overview cards always show the current month; other months are in
  // the "Monthly Usage Report" sheet (Sagemaker / Chatbot / Total spent).
  const [reportOpen, setReportOpen] = useState(false);
  const [reportIdx, setReportIdx] = useState(0);
  const [reportRows, setReportRows] = useState<ProviderUsage[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  // Web "All Pricing" modal (every provider's models with Override/Revert).
  const [allPricingOpen, setAllPricingOpen] = useState(false);
  const [usage, setUsage] = useState<ProviderUsage[]>([]);
  const [usageLoading, setUsageLoading] = useState(false);
  const [budgetsList, setBudgetsList] = useState<any[]>([]);
  const [budgetsMap, setBudgetsMap] = useState<Record<string, any>>({});
  const [quotaProvider, setQuotaProvider] = useState<any | null>(null);

  const modelRef = useRef({ chat: '', ocr: '' });
  modelRef.current = { chat: chatModel, ocr: ocrModel };

  /* ------------------------------ Loaders ------------------------------ */

  const loadModels = useCallback(async () => {
    const [hier, savedChat, savedOcr] = await Promise.allSettled([
      getModelsHierarchy(),
      getSavedLlm('chatbot'),
      getSavedLlm('ocr'),
    ]);
    const list =
      hier.status === 'fulfilled' &&
      hier.value?.success &&
      Array.isArray(hier.value?.data)
        ? hier.value.data
        : [];
    setProviders(list);
    if (!list.length) {
      return;
    }
    const ownerOf = (name: string) =>
      list.find(p =>
        p.models?.some(m => m.model_name?.toLowerCase() === name.toLowerCase()),
      );

    const apply = (
      name: string,
      setModel: (m: string) => void,
      setProv: (id: number) => void,
    ) => {
      if (name) {
        setModel(name);
        setProv((ownerOf(name) ?? list[0]).provider_id);
      } else {
        setModel(list[0].models?.[0]?.model_name || '');
        setProv(list[0].provider_id);
      }
    };
    // Saved selection wins; otherwise keep the current pick (e.g. after a
    // pricing refresh), else the first provider's first model.
    const chatName =
      (savedChat.status === 'fulfilled' ? savedChat.value?.llm_name : '') ||
      modelRef.current.chat;
    apply(chatName, setChatModel, setChatProviderId);

    const ocrRec = savedOcr.status === 'fulfilled' ? savedOcr.value : null;
    const ocrName =
      (ocrRec?.llm_name && ocrRec?.platform === 'ocr' ? ocrRec.llm_name : '') ||
      modelRef.current.ocr;
    apply(ocrName, setOcrModel, setOcrProviderId);
  }, []);

  const loadPrompts = useCallback(async (only?: PromptPlatform[]) => {
    const platforms = only ?? [
      PLATFORMS.CHATBOT_PA,
      PLATFORMS.CHATBOT_NYC,
      PLATFORMS.SAGEMAKER_OCR,
    ];
    const results = await Promise.allSettled(platforms.map(getPrompts));
    setPrompts(prev => {
      const next = { ...prev };
      platforms.forEach((p, i) => {
        const r = results[i];
        if (r.status === 'fulfilled' && Array.isArray(r.value?.data)) {
          next[p] = r.value.data;
        } else if (!only) {
          next[p] = [];
        }
      });
      return next;
    });
    return results;
  }, []);

  const loadContext = useCallback(async () => {
    try {
      const res = await getContextSettings();
      const d = res?.success ? res.data : null;
      if (!d) {
        return;
      }
      const ctx =
        d.context_window_tokens ?? d.context_output_tokens ?? d.context_window;
      const hist = d.conversation_history_limit ?? d.conversation_history;
      if (ctx !== undefined && ctx !== null) {
        const n = Number(ctx);
        setContextWindow(
          isNaN(n)
            ? `${OUTPUT_LENGTH_MAX}`
            : String(
                Math.min(OUTPUT_LENGTH_MAX, Math.max(OUTPUT_LENGTH_MIN, n)),
              ),
        );
      }
      if (hist !== undefined && hist !== null) {
        const n = Number(hist);
        setHistoryLimit(
          isNaN(n)
            ? `${HISTORY_MIN}`
            : String(Math.min(HISTORY_MAX, Math.max(HISTORY_MIN, n))),
        );
      }
    } catch {
      /* keep defaults, like the web */
    }
  }, []);

  const loadBudgets = useCallback(async () => {
    try {
      const list = await getProviderBudgets();
      setBudgetsList(list);
      const map: Record<string, any> = {};
      list.forEach(b => {
        const k = getProviderQuotaKey(b);
        if (k) {
          map[k] = b;
        }
      });
      setBudgetsMap(map);
    } catch {
      /* the web only logs this */
    }
  }, []);

  const loadReport = useCallback(async (idx: number) => {
    setReportIdx(idx);
    setReportLoading(true);
    try {
      setReportRows(await getMonthlyUsage(THREE_MONTHS[idx].date));
    } catch {
      setReportRows([]);
    } finally {
      setReportLoading(false);
    }
  }, []);

  const loadUsage = useCallback(async (idx: number) => {
    setUsageLoading(true);
    try {
      setUsage(await getMonthlyUsage(THREE_MONTHS[idx].date));
    } catch {
      setUsage([]);
    } finally {
      setUsageLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      loadModels(),
      loadPrompts(),
      loadContext(),
      loadBudgets(),
      loadUsage(0),
    ]).finally(() => alive && setInitialLoading(false));
    return () => {
      alive = false;
    };
  }, [loadModels, loadPrompts, loadContext, loadBudgets, loadUsage]);

  /* ------------------------------ Derived ------------------------------ */

  const chatProvider = useMemo(
    () =>
      providers.find(p => p.provider_id === chatProviderId) ??
      providers[0] ??
      null,
    [providers, chatProviderId],
  );
  const ocrProvider = useMemo(
    () =>
      providers.find(p => p.provider_id === ocrProviderId) ??
      providers[0] ??
      null,
    [providers, ocrProviderId],
  );
  const findModel = (prov: LlmProvider | null, name: string) =>
    name
      ? prov?.models?.find(
          m => m.model_name?.toLowerCase() === name.toLowerCase(),
        ) ?? null
      : null;

  const allPrompts = useMemo(
    () => [
      ...prompts[PLATFORMS.CHATBOT_PA],
      ...prompts[PLATFORMS.CHATBOT_NYC],
      ...prompts[PLATFORMS.SAGEMAKER_OCR],
    ],
    [prompts],
  );
  const promptByKey = useCallback(
    (key: string) => allPrompts.find(p => p.file_key === key) ?? null,
    [allPrompts],
  );
  const textOf = useCallback(
    (key: string) =>
      edited[key] !== undefined
        ? edited[key]
        : promptByKey(key)?.active_prompt || '',
    [edited, promptByKey],
  );
  const isDraft = useCallback(
    (key: string) => {
      const p = promptByKey(key);
      return edited[key] !== undefined && edited[key] !== p?.active_prompt;
    },
    [edited, promptByKey],
  );

  const chatPlatform =
    jurisdiction === 'pennsylvania'
      ? PLATFORMS.CHATBOT_PA
      : PLATFORMS.CHATBOT_NYC;
  const chatFileKey = useMemo(() => {
    const list = prompts[chatPlatform];
    const wanted = CHATBOT_FILE_KEYS[jurisdiction];
    return (
      list.find(p => p.file_key === wanted)?.file_key ??
      list.find(p => p.file_key.includes('system_prompt'))?.file_key ??
      list[0]?.file_key ??
      null
    );
  }, [prompts, chatPlatform, jurisdiction]);

  const ocrList = prompts[PLATFORMS.SAGEMAKER_OCR];
  const ocrCategories = useMemo(() => {
    const s = new Set<string>();
    ocrList.forEach(p => s.add(getPromptCategory(p.file_key)));
    return ['All', ...Array.from(s)];
  }, [ocrList]);
  const shownOcr = useMemo(() => {
    const q = ocrQuery.trim().toLowerCase();
    return ocrList.filter(p => {
      const cat = getPromptCategory(p.file_key);
      const okCat =
        ocrCategory === 'All' ||
        cat.toLowerCase() === ocrCategory.toLowerCase();
      const okQ =
        !q ||
        getPromptTitle(p.file_key).toLowerCase().includes(q) ||
        p.file_key.toLowerCase().includes(q) ||
        (p.active_prompt || '').toLowerCase().includes(q);
      return okCat && okQ;
    });
  }, [ocrList, ocrCategory, ocrQuery]);

  const ctxNum = parseInt(contextWindow, 10);
  const ctxInvalid =
    contextWindow === '' ||
    isNaN(ctxNum) ||
    ctxNum < OUTPUT_LENGTH_MIN ||
    ctxNum > OUTPUT_LENGTH_MAX;
  const histNum = parseInt(historyLimit, 10);
  const histInvalid =
    historyLimit === '' ||
    isNaN(histNum) ||
    histNum < HISTORY_MIN ||
    histNum > HISTORY_MAX;

  const draftCount = useMemo(
    () => Object.keys(edited).filter(isDraft).length,
    [edited, isDraft],
  );

  const providerCards = useMemo(() => {
    const merged: any[] = [];
    const seen = new Set<string>();
    usage.forEach(item => {
      const k = getProviderQuotaKey(item);
      if (k) {
        seen.add(k);
      }
      const b = k ? budgetsMap[k] : null;
      merged.push(
        b
          ? { ...b, ...item, budgetRecord: b }
          : { ...item, budgetRecord: item },
      );
    });
    budgetsList.forEach(b => {
      const k = getProviderQuotaKey(b);
      if (k && seen.has(k)) {
        return;
      }
      if (k) {
        seen.add(k);
      }
      merged.push({
        ...b,
        provider: b.provider_name || b.provider_slug,
        total_tokens: b.total_tokens || 0,
        total_cost_usd: b.spent_usd || 0,
        percentage: b.usage_pct || 0,
        budgetRecord: b,
      });
    });
    return merged;
  }, [usage, budgetsMap, budgetsList]);

  /* ------------------------------ Actions ------------------------------ */

  const pickProvider = (kind: 'chat' | 'ocr', id: number) => {
    const prov = providers.find(p => p.provider_id === id);
    const first = prov?.models?.[0]?.model_name || '';
    if (kind === 'chat') {
      setChatProviderId(id);
      setChatModel(first);
    } else {
      setOcrProviderId(id);
      setOcrModel(first);
    }
  };

  const onSync = async () => {
    if (syncing) {
      return;
    }
    setSyncing(true);
    try {
      const res = await syncModelPricing();
      if (res?.success) {
        await loadModels();
        const d = res.data || {};
        notify(
          res.message ||
            `Synced pricing for ${d.updated_count ?? 0} model(s) (${
              d.preserved_manual_count ?? 0
            } manual preserved, ${d.discrepancy_count ?? 0} discrepancies).`,
        );
      } else {
        notify(res?.error || 'Failed to sync model pricing.');
      }
    } catch (e) {
      notify(errText(e, 'Failed to sync model pricing.'));
    } finally {
      setSyncing(false);
    }
  };

  const openPricing = (m: LlmModel) => {
    const pr = getModelPricing(m);
    setPricingTarget(m);
    setInPrice(pr?.inputCost != null ? String(pr.inputCost) : '');
    setOutPrice(pr?.outputCost != null ? String(pr.outputCost) : '');
    setPriceError('');
  };

  const savePricing = async () => {
    if (!pricingTarget || savingPrice) {
      return;
    }
    const i = Number(inPrice);
    const o = Number(outPrice);
    if (
      inPrice === '' ||
      isNaN(i) ||
      i < 0 ||
      outPrice === '' ||
      isNaN(o) ||
      o < 0
    ) {
      setPriceError(
        'Please enter valid non-negative USD prices per 1M tokens.',
      );
      return;
    }
    setSavingPrice(true);
    setPriceError('');
    try {
      const res = await overrideModelPricing(pricingTarget, i, o);
      if (res?.success) {
        await loadModels();
        notify(
          res.message ||
            `Manual pricing saved for ${
              pricingTarget.display_name || pricingTarget.model_name
            }.`,
        );
        setPricingTarget(null);
      } else {
        const msg = res?.error || 'Failed to update model pricing.';
        setPriceError(msg);
        notify(msg);
      }
    } catch (e) {
      const msg = errText(e, 'Failed to update model pricing.');
      setPriceError(msg);
      notify(msg);
    } finally {
      setSavingPrice(false);
    }
  };

  // Revert straight from the All Pricing list (web handleClearPricingOverride).
  const [revertingId, setRevertingId] = useState<string | null>(null);
  const revertModel = async (m: LlmModel) => {
    const id = String(m.id ?? m.model_name);
    if (revertingId) {
      return;
    }
    setRevertingId(id);
    try {
      const res = await clearModelPricingOverride(m);
      if (res?.success) {
        await loadModels();
        notify(
          res.message ||
            `Reverted ${
              m.display_name || m.model_name
            } to auto-synced pricing.`,
        );
      } else {
        notify(res?.error || 'Failed to clear manual override.');
      }
    } catch (e) {
      notify(errText(e, 'Failed to clear manual override.'));
    } finally {
      setRevertingId(null);
    }
  };

  const clearPricing = async () => {
    if (!pricingTarget || savingPrice) {
      return;
    }
    setSavingPrice(true);
    setPriceError('');
    try {
      const res = await clearModelPricingOverride(pricingTarget);
      if (res?.success) {
        await loadModels();
        notify(
          res.message ||
            `Reverted ${
              pricingTarget.display_name || pricingTarget.model_name
            } to auto-synced pricing.`,
        );
        setPricingTarget(null);
      } else {
        const msg = res?.error || 'Failed to clear manual override.';
        setPriceError(msg);
        notify(msg);
      }
    } catch (e) {
      const msg = errText(e, 'Failed to clear manual override.');
      setPriceError(msg);
      notify(msg);
    } finally {
      setSavingPrice(false);
    }
  };

  const doReset = async () => {
    if (!resetTarget || resetting) {
      return;
    }
    setResetting(true);
    try {
      if (resetTarget === 'ALL') {
        await resetAllPrompts(adminId, PLATFORMS.SAGEMAKER_OCR);
        const [r] = await loadPrompts([PLATFORMS.SAGEMAKER_OCR]);
        if (r.status === 'fulfilled' && Array.isArray(r.value?.data)) {
          const keys = new Set(r.value.data.map(p => p.file_key));
          setEdited(prev =>
            Object.fromEntries(
              Object.entries(prev).filter(([k]) => !keys.has(k)),
            ),
          );
        }
        notify('All document reading instructions restored to defaults!');
      } else {
        const key = resetTarget;
        const platform = platformForKey(key);
        const res = await resetPrompt(adminId, key, platform);
        if (!res?.success) {
          throw new Error(res?.error || 'reset failed');
        }
        const master = res.data?.master_prompt || res.data?.active_prompt;
        setEdited(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        setPrompts(prev => ({
          ...prev,
          [platform]: prev[platform].map(p =>
            p.file_key === key
              ? { ...p, active_prompt: master, is_modified: false }
              : p,
          ),
        }));
        notify(
          platform === PLATFORMS.SAGEMAKER_OCR
            ? 'Instruction restored to default settings!'
            : 'Chat assistant instructions restored to defaults!',
        );
      }
      setResetTarget(null);
    } catch {
      notify('Failed to reset instruction. Please try again.');
    } finally {
      setResetting(false);
    }
  };

  // Web handleSaveChanges: models + context + edited prompts in parallel,
  // then refresh the prompts. Unlike the web (active region only), edits to
  // both chat regions are saved, each under its own platform.
  const onSave = async () => {
    if (ctxInvalid) {
      notify(
        `Response length must be between ${OUTPUT_LENGTH_MIN} and ${OUTPUT_LENGTH_MAX} tokens.`,
      );
      return;
    }
    if (histInvalid) {
      notify(
        `Conversation memory must be between ${HISTORY_MIN} and ${HISTORY_MAX} messages.`,
      );
      return;
    }
    if (!adminId) {
      notify('Failed to save changes.');
      return;
    }
    setSaving(true);
    try {
      const calls: Promise<unknown>[] = [];
      if (chatModel) {
        calls.push(saveLlm(adminId, chatModel, 'chatbot'));
      }
      if (ocrModel) {
        calls.push(saveLlm(adminId, ocrModel, 'ocr'));
      }
      calls.push(saveContextSettings(adminId, ctxNum, histNum));

      const toSave: PromptUpdate[] = Object.keys(edited)
        .filter(isDraft)
        .map(k => ({
          file_key: k,
          content: edited[k],
          prompt_platform: platformForKey(k),
        }));
      if (toSave.length) {
        calls.push(savePrompts(adminId, toSave));
      }

      await Promise.all(calls);
      try {
        const platforms = Array.from(
          new Set<PromptPlatform>([
            chatPlatform,
            PLATFORMS.SAGEMAKER_OCR,
            ...toSave.map(p => p.prompt_platform as PromptPlatform),
          ]),
        );
        await loadPrompts(platforms);
        setEdited(prev =>
          Object.fromEntries(
            Object.entries(prev).filter(
              ([k]) => !toSave.some(p => p.file_key === k),
            ),
          ),
        );
      } catch {
        /* non-blocking */
      }
      notify('AI models, instructions, and settings saved successfully!');
    } catch (e) {
      notify(errText(e, 'Failed to save changes.'));
    } finally {
      setSaving(false);
    }
  };

  /* ------------------------------ Render ------------------------------- */

  const renderCostInfo = (m: LlmModel | null) => {
    if (!m) {
      return null;
    }
    const pr = getModelPricing(m);
    const updated = formatUpdatedAt(m.price_updated_at);
    const sources = m.source_prices
      ? SOURCE_LABELS.filter(([k]) => m.source_prices?.[k])
      : [];
    return (
      <View style={st.costBox}>
        {pr ? (
          <>
            <Text style={st.costText}>
              Costs{' '}
              <Text style={st.costStrong}>{formatTokenCost(pr.inputCost)}</Text>{' '}
              for reading text and{' '}
              <Text style={st.costStrong}>
                {formatTokenCost(pr.outputCost)}
              </Text>{' '}
              for AI replies
            </Text>
            <View style={st.badgeRow}>
              <Text style={st.mutedBadge}>Per 1M tokens</Text>
              {m.is_manual_override ? (
                <View style={[st.badge, st.overrideBadge]}>
                  <Image source={icLock} style={st.badgeIcon} />
                  <Text style={st.overrideText}>Manual Override</Text>
                </View>
              ) : (
                <Text style={st.mutedBadge}>Source: System</Text>
              )}
              {m.has_source_discrepancy ? (
                <Text style={st.warnBadge}>⚠ Sources differ</Text>
              ) : null}
            </View>
            {m.has_source_discrepancy && sources.length ? (
              <View style={st.sourceBox}>
                {sources.map(([k, label]) => {
                  const s = m.source_prices?.[k] || {};
                  const sIn =
                    s.input_price_per_million ?? s.input ?? s.input_cost;
                  const sOut =
                    s.output_price_per_million ?? s.output ?? s.output_cost;
                  return (
                    <Text key={k} style={st.sourceLine}>
                      {label}: in{' '}
                      {formatTokenCost(sIn != null ? Number(sIn) : null)} · out{' '}
                      {formatTokenCost(sOut != null ? Number(sOut) : null)}
                    </Text>
                  );
                })}
              </View>
            ) : null}
            {updated ? <Text style={st.updated}>Updated {updated}</Text> : null}
          </>
        ) : (
          <Text style={st.costText}>
            Pricing details are not available for this model yet.
          </Text>
        )}
        <TouchableOpacity
          activeOpacity={0.8}
          style={st.linkBtn}
          onPress={() => openPricing(m)}
        >
          <Image source={icEdit} style={st.linkIcon} />
          <Text style={st.linkText}>Edit Price</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderModelBlock = (
    kind: 'chat' | 'ocr',
    title: string,
    desc: string,
    prov: LlmProvider | null,
    model: string,
    setModel: (m: string) => void,
  ) => (
    <View style={st.block}>
      <Text style={st.blockTitle}>{title}</Text>
      <Text style={st.blockDesc}>{desc}</Text>
      <Text style={st.label}>Provider</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={st.chipRow}
      >
        {providers.map(p => {
          const on = p.provider_id === prov?.provider_id;
          return (
            <TouchableOpacity
              key={p.provider_id}
              activeOpacity={0.8}
              style={[st.chip, on && st.chipOn]}
              onPress={() => pickProvider(kind, p.provider_id)}
            >
              <Text style={[st.chipText, on && st.chipTextOn]}>
                {p.provider_name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <Text style={st.label}>Model</Text>
      {(prov?.models ?? []).length === 0 ? (
        <Text style={st.empty}>No active models</Text>
      ) : (
        <View style={st.optionList}>
          {(prov?.models ?? []).map(m => {
            const on = m.model_name?.toLowerCase() === model.toLowerCase();
            return (
              <TouchableOpacity
                key={String(m.id ?? m.model_name)}
                activeOpacity={0.7}
                style={st.option}
                onPress={() => setModel(m.model_name)}
              >
                <View style={[st.radio, on && st.radioOn]}>
                  {on ? <View style={st.radioDot} /> : null}
                </View>
                <Text
                  style={[st.optionText, on && st.optionTextOn]}
                  numberOfLines={1}
                >
                  {m.display_name || m.model_name}
                </Text>
                {m.is_manual_override ? (
                  <Image source={icLock} style={st.optionLock} />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {renderCostInfo(findModel(prov, model))}
    </View>
  );

  const renderModels = () => (
    <View style={st.card}>
      <View style={st.cardHead}>
        <View style={st.flex1}>
          <Text style={st.title}>AI Provider & Model Selection</Text>
          <Text style={st.subtitle}>
            Choose which AI service powers each feature across your workspace.
          </Text>
        </View>
      </View>
      {providers.length > 0 ? (
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={syncing}
          style={st.outlineBtn}
          onPress={onSync}
        >
          {syncing ? (
            <ActivityIndicator size="small" color={appColors.maroon} />
          ) : null}
          <Text style={st.outlineBtnText}>
            {syncing ? 'Syncing...' : '↻  Sync Pricing'}
          </Text>
        </TouchableOpacity>
      ) : null}
      {providers.length > 0 ? (
        <TouchableOpacity
          activeOpacity={0.8}
          style={st.outlineBtn}
          onPress={() => setAllPricingOpen(true)}
        >
          <Text style={st.outlineBtnText}>All Pricing</Text>
        </TouchableOpacity>
      ) : null}
      {providers.length === 0 ? (
        <View style={st.emptyBox}>
          <Text style={st.emptyTitle}>No AI Providers Available</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            style={st.outlineBtn}
            onPress={() => loadModels().catch(() => {})}
          >
            <Text style={st.outlineBtnText}>Retry Loading Providers</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {renderModelBlock(
            'chat',
            'Assistant Chat (Q&A)',
            'Answers user questions in chat based on property records and search results.',
            chatProvider,
            chatModel,
            setChatModel,
          )}
          {renderModelBlock(
            'ocr',
            'Document Reading (OCR)',
            'Scans and pulls key information automatically from uploaded PDF documents.',
            ocrProvider,
            ocrModel,
            setOcrModel,
          )}
        </>
      )}
    </View>
  );

  const stepper = (
    value: string,
    setValue: (v: string) => void,
    min: number,
    max: number,
    step: number,
    unit: string,
    invalid: boolean,
  ) => {
    const n = parseInt(value, 10);
    const bump = (d: number) => {
      const base = isNaN(n) ? min : n;
      setValue(String(Math.min(max, Math.max(min, base + d))));
    };
    return (
      <View style={st.stepRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          style={st.stepBtn}
          disabled={!isNaN(n) && n <= min}
          onPress={() => bump(-step)}
        >
          <Text style={st.stepBtnText}>−</Text>
        </TouchableOpacity>
        <View style={[st.stepInputWrap, invalid && st.inputInvalid]}>
          <TextInput
            value={value}
            onChangeText={t => setValue(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            style={st.stepInput}
            maxLength={4}
          />
          <Text style={st.stepUnit}>{unit}</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.8}
          style={st.stepBtn}
          disabled={!isNaN(n) && n >= max}
          onPress={() => bump(step)}
        >
          <Text style={st.stepBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderSettings = () => (
    <View style={st.card}>
      <Text style={st.title}>Response Length & Chat Memory</Text>
      <View style={st.note}>
        <Text style={st.noteText}>
          <Text style={st.noteStrong}>Helpful Note: </Text>
          The Maximum Reply Length setting only applies to chat answers. Reading
          and extracting uploaded documents will always run at full capacity so
          that no property details are missed.
        </Text>
      </View>

      <View style={st.fieldHead}>
        <Text style={st.fieldLabel}>Maximum Reply Length (Tokens)</Text>
        <Text style={st.pill}>Chat replies only</Text>
      </View>
      {stepper(
        contextWindow,
        setContextWindow,
        OUTPUT_LENGTH_MIN,
        OUTPUT_LENGTH_MAX,
        10,
        'tokens',
        ctxInvalid,
      )}
      {ctxInvalid ? (
        <Text style={st.error}>
          Response length must be between {OUTPUT_LENGTH_MIN} and{' '}
          {OUTPUT_LENGTH_MAX} tokens.
        </Text>
      ) : (
        <Text style={st.hint}>
          Recommended: {OUTPUT_LENGTH_MIN} – {OUTPUT_LENGTH_MAX} tokens (approx.
          150–300 words). Applies to chat replies only.
        </Text>
      )}

      <View style={[st.fieldHead, st.mt20]}>
        <Text style={st.fieldLabel}>Chat Memory (Recent Messages)</Text>
        <Text style={st.pillMuted}>
          Min: {HISTORY_MIN} • Max: {HISTORY_MAX}
        </Text>
      </View>
      {stepper(
        historyLimit,
        setHistoryLimit,
        HISTORY_MIN,
        HISTORY_MAX,
        1,
        'messages',
        histInvalid,
      )}
      {histInvalid ? (
        <Text style={st.error}>
          Conversation memory must be between {HISTORY_MIN} and {HISTORY_MAX}{' '}
          messages.
        </Text>
      ) : (
        <Text style={st.hint}>
          How many recent messages the assistant remembers during a
          conversation. More messages help with follow-up questions.
        </Text>
      )}
    </View>
  );

  const promptBadge = (key: string) => {
    if (isDraft(key)) {
      return <Text style={st.draftBadge}>Unsaved edit</Text>;
    }
    if (promptByKey(key)?.is_modified) {
      return <Text style={st.customBadge}>Customized</Text>;
    }
    return null;
  };

  const renderChatPrompt = () => {
    const regionName =
      jurisdiction === 'pennsylvania' ? 'Pennsylvania' : 'New York';
    return (
      <>
        <View style={st.segment}>
          {(['pennsylvania', 'new_york'] as Jurisdiction[]).map(j => (
            <TouchableOpacity
              key={j}
              activeOpacity={0.8}
              style={[st.segBtn, jurisdiction === j && st.segBtnOn]}
              onPress={() => setJurisdiction(j)}
            >
              <Text style={[st.segText, jurisdiction === j && st.segTextOn]}>
                {j === 'pennsylvania' ? 'Pennsylvania' : 'New York'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {!chatFileKey ? (
          <View style={st.emptyBox}>
            <Text style={st.emptyTitle}>No Instructions Available</Text>
            <Text style={st.emptyText}>
              No system instructions are currently configured for {regionName}.
            </Text>
            <TouchableOpacity
              activeOpacity={0.8}
              style={st.outlineBtn}
              onPress={() => loadPrompts([chatPlatform]).catch(() => {})}
            >
              <Text style={st.outlineBtnText}>Reload Instructions</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={st.block}>
            <View style={st.rowBetween}>
              <Text style={[st.blockTitle, st.flex1]}>
                {getPromptTitle(chatFileKey)}
              </Text>
              {promptBadge(chatFileKey)}
            </View>
            <Text style={st.blockDesc}>
              {jurisdiction === 'pennsylvania'
                ? 'Instructions for Pennsylvania: guides the assistant on reviewing deeds, verifying ownership history, and handling missing or unclear records.'
                : 'Instructions for New York: guides the assistant on NYC ACRIS property records, borough filing formats, and title documentation rules.'}
            </Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setEditorKey(chatFileKey)}
            >
              <Text style={st.preview} numberOfLines={10}>
                {textOf(chatFileKey) || 'No instruction text yet.'}
              </Text>
            </TouchableOpacity>
            <Text style={st.charCount}>
              {(textOf(chatFileKey) || '').length} characters
            </Text>
            <View style={st.actionRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={st.smallBtn}
                onPress={() => setEditorKey(chatFileKey)}
              >
                <Text style={st.smallBtnText}>Edit Instructions</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                style={st.smallBtnGhost}
                onPress={() => setResetTarget(chatFileKey)}
              >
                <Text style={st.smallBtnGhostText}>Reset</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </>
    );
  };

  const renderOcrPrompts = () =>
    ocrList.length === 0 ? (
      <View style={st.emptyBox}>
        <Text style={st.emptyTitle}>No Document Reading Rules Available</Text>
        <TouchableOpacity
          activeOpacity={0.8}
          style={st.outlineBtn}
          onPress={() => loadPrompts([PLATFORMS.SAGEMAKER_OCR]).catch(() => {})}
        >
          <Text style={st.outlineBtnText}>Reload Document Rules</Text>
        </TouchableOpacity>
      </View>
    ) : (
      <>
        <View style={st.searchBox}>
          <Image source={icSearch} style={st.searchIcon} />
          <TextInput
            value={ocrQuery}
            onChangeText={setOcrQuery}
            placeholder="Search instructions by topic or keyword..."
            placeholderTextColor={appColors.gray}
            style={st.searchInput}
          />
          {ocrQuery ? (
            <TouchableOpacity onPress={() => setOcrQuery('')}>
              <Text style={st.clear}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={st.chipRow}
        >
          {ocrCategories.map(c => {
            const on = c === ocrCategory;
            return (
              <TouchableOpacity
                key={c}
                activeOpacity={0.8}
                style={[st.chip, on && st.chipOn]}
                onPress={() => setOcrCategory(c)}
              >
                <Text style={[st.chipText, on && st.chipTextOn]}>{c}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <TouchableOpacity
          activeOpacity={0.8}
          style={[st.outlineBtn, st.mb12]}
          onPress={() => setResetTarget('ALL')}
        >
          <Text style={st.outlineBtnText}>Reset All to Defaults</Text>
        </TouchableOpacity>
        {shownOcr.length === 0 ? (
          <View style={st.emptyBox}>
            <Text style={st.emptyTitle}>
              No instructions match your search or filter
            </Text>
            <Text style={st.emptyText}>
              Try resetting the filter category or clearing your search query.
            </Text>
          </View>
        ) : (
          shownOcr.map(p => (
            <TouchableOpacity
              key={p.file_key}
              activeOpacity={0.85}
              style={st.promptCard}
              onPress={() => setEditorKey(p.file_key)}
            >
              <View style={st.rowBetween}>
                <Text style={st.promptCat}>
                  {getPromptCategory(p.file_key)}
                </Text>
                {promptBadge(p.file_key)}
              </View>
              <Text style={st.promptTitle}>{getPromptTitle(p.file_key)}</Text>
              <Text style={st.promptPreview} numberOfLines={3}>
                {textOf(p.file_key)}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </>
    );

  const renderInstructions = () => (
    <View style={st.card}>
      <Text style={st.title}>AI Instructions & Guidelines</Text>
      <Text style={st.subtitle}>
        Guiding rules that instruct the AI on how to read title documents,
        answer questions, and apply state-specific standards.
      </Text>
      <View style={[st.segment, st.mt12]}>
        {(
          [
            ['chatbot', 'Chat Assistant'],
            ['ocr', 'Document Reading Rules'],
          ] as const
        ).map(([k, label]) => (
          <TouchableOpacity
            key={k}
            activeOpacity={0.8}
            style={[st.segBtn, promptTab === k && st.segBtnOn]}
            onPress={() => setPromptTab(k)}
          >
            <Text style={[st.segText, promptTab === k && st.segTextOn]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {promptTab === 'chatbot' ? renderChatPrompt() : renderOcrPrompts()}
    </View>
  );

  const renderUsage = () => (
    <View style={st.card}>
      <Text style={st.title}>Monthly Usage Overview</Text>
      <Text style={st.subtitle}>
        Track monthly usage and remaining balance for each AI provider. Tokens
        are small units of text processed by the AI.
      </Text>
      <View style={[st.rowBetween, st.mt12]}>
        <Text style={st.monthLabel}>{THREE_MONTHS[0].label}</Text>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            setReportOpen(true);
            loadReport(0);
          }}
        >
          <Text style={st.quotaBtn}>View Usage Details ›</Text>
        </TouchableOpacity>
      </View>
      {usageLoading ? (
        <ActivityIndicator color={appColors.maroon} style={st.mv16} />
      ) : providerCards.length === 0 ? (
        <View style={st.emptyBox}>
          <Text style={st.emptyTitle}>No Usage Data Available</Text>
        </View>
      ) : (
        providerCards.map((item, idx) => {
          const name = getProviderDisplayName(item);
          const src = item.budgetRecord || item;
          const active = extractActiveBudget(src);
          const meta = statusMeta(
            active?.status ?? src?.status,
            active?.statusLabel ?? src?.status_label,
          );
          const pct = Math.min(
            100,
            Math.round(active ? active.usagePct : item?.percentage || 0),
          );
          const total =
            Number(
              active?.totalTokens ??
                src?.total_tokens ??
                item?.total_tokens ??
                0,
            ) || 0;
          const inT =
            Number(
              active?.inputTokens ??
                src?.input_tokens ??
                item?.input_tokens ??
                0,
            ) || 0;
          const outT =
            Number(
              active?.outputTokens ??
                src?.output_tokens ??
                item?.output_tokens ??
                0,
            ) || 0;
          const spent =
            Number(
              active?.spentUsd ?? src?.spent_usd ?? item?.total_cost_usd ?? 0,
            ) || 0;
          return (
            <TouchableOpacity
              key={getProviderQuotaKey(item) || `${idx}-${name}`}
              activeOpacity={0.85}
              style={st.usageCard}
              onPress={() => setQuotaProvider(item)}
            >
              <View style={st.rowBetween}>
                <Text style={[st.blockTitle, st.flex1]} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={st.quotaBtn}>Edit Quota</Text>
              </View>
              <View style={st.barRow}>
                <View style={st.barTrack}>
                  <View
                    style={[
                      st.barFill,
                      { width: `${pct}%`, backgroundColor: meta.bar },
                    ]}
                  />
                </View>
                <Text style={[st.barPct, { color: meta.fg }]}>{pct}%</Text>
              </View>
              <View style={st.statRow}>
                <View style={st.stat}>
                  <Text style={st.statLabel}>Used this month</Text>
                  <Text style={st.statValue}>{fmtInt(total)}</Text>
                  {inT > 0 || outT > 0 ? (
                    <Text style={st.statSub}>
                      In {fmtInt(inT)} · Out {fmtInt(outT)}
                    </Text>
                  ) : null}
                </View>
                <View style={st.stat}>
                  <Text style={st.statLabel}>Cost</Text>
                  <Text style={st.statValue}>{fmtUsd(spent)}</Text>
                  {active ? (
                    <Text style={st.statSub}>
                      Left {fmtUsd(active.remainingUsd)}
                    </Text>
                  ) : null}
                </View>
                <View style={st.stat}>
                  <Text style={st.statLabel}>Status</Text>
                  <Text
                    style={[
                      st.statusBadge,
                      { color: meta.fg, backgroundColor: meta.bg },
                    ]}
                  >
                    {meta.label}
                  </Text>
                </View>
              </View>
              {active ? (
                <Text style={st.quotaLine}>
                  Quota: {fmtUsd(active.budgetUsd)}
                  {active.startDate && active.endDate
                    ? `  ·  ${formatQuotaDate(
                        active.startDate,
                      )} – ${formatQuotaDate(active.endDate)}`
                    : ''}
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );

  const showSave = section !== 'usage';

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={st.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
        translucent={false}
      />
      <View style={[st.top, { paddingTop: insets.top + scaleWidth(10) }]}>
        <View style={st.header}>
          <TouchableOpacity
            style={st.backBtn}
            activeOpacity={0.8}
            onPress={() => navigation.goBack()}
          >
            <Image source={icChevron} style={st.backIcon} />
          </TouchableOpacity>
          <Text style={st.headerTitle}>AI Governance</Text>
          <View style={st.backBtnPlaceholder} />
        </View>
        <View style={st.tabs}>
          {SECTIONS.map(s => (
            <TouchableOpacity
              key={s.key}
              activeOpacity={0.8}
              style={[st.tab, section === s.key && st.tabOn]}
              onPress={() => setSection(s.key)}
            >
              <Text style={[st.tabText, section === s.key && st.tabTextOn]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {initialLoading ? (
        <ActivityIndicator
          color={appColors.maroon}
          size="large"
          style={st.mv40}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            st.scroll,
            {
              paddingBottom: insets.bottom + scaleWidth(showSave ? 110 : 24),
            },
          ]}
        >
          {section === 'models' && renderModels()}
          {section === 'instructions' && renderInstructions()}
          {section === 'settings' && renderSettings()}
          {section === 'usage' && renderUsage()}
        </ScrollView>
      )}

      {showSave && !initialLoading ? (
        <View
          style={[
            st.saveBar,
            { paddingBottom: insets.bottom + scaleWidth(12) },
          ]}
        >
          {ctxInvalid || histInvalid ? (
            <Text style={st.saveHint}>
              Fix the reply length / memory values to save.
            </Text>
          ) : draftCount > 0 ? (
            <Text style={st.saveHint}>
              {draftCount} unsaved instruction edit{draftCount > 1 ? 's' : ''}
            </Text>
          ) : null}
          <TouchableOpacity
            activeOpacity={0.9}
            disabled={saving || ctxInvalid || histInvalid}
            style={[
              st.saveBtn,
              (saving || ctxInvalid || histInvalid) && st.disabled,
            ]}
            onPress={onSave}
          >
            {saving ? <ActivityIndicator color={appColors.white} /> : null}
            <Text style={st.saveBtnText}>
              {saving ? 'Saving Changes...' : 'Save Changes'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <PromptEditorModal
        fileKey={editorKey}
        text={editorKey ? textOf(editorKey) : ''}
        badge={editorKey ? promptBadge(editorKey) : null}
        list={
          editorKey && platformForKey(editorKey) === PLATFORMS.SAGEMAKER_OCR
            ? shownOcr.map(p => p.file_key)
            : []
        }
        onChange={t =>
          editorKey && setEdited(prev => ({ ...prev, [editorKey]: t }))
        }
        onNavigate={setEditorKey}
        onReset={() => editorKey && setResetTarget(editorKey)}
        onClose={() => setEditorKey(null)}
        resetModal={
          <ConfirmModal
            visible={!!resetTarget && !!editorKey}
            title="Reset to default?"
            message="This restores the instruction to its original default text."
            confirmLabel="Reset"
            danger
            loading={resetting}
            onConfirm={doReset}
            onCancel={() => setResetTarget(null)}
          />
        }
      />

      <ConfirmModal
        visible={!!resetTarget && !editorKey}
        title={
          resetTarget === 'ALL'
            ? 'Reset all document reading rules?'
            : 'Reset to default?'
        }
        message={
          resetTarget === 'ALL'
            ? 'Every document reading instruction will be restored to its original default text.'
            : 'This restores the instruction to its original default text.'
        }
        confirmLabel="Reset"
        danger
        loading={resetting}
        onConfirm={doReset}
        onCancel={() => setResetTarget(null)}
      />

      <UsageReportModal
        visible={reportOpen}
        monthIdx={reportIdx}
        rows={reportRows}
        loading={reportLoading}
        onMonth={loadReport}
        onClose={() => setReportOpen(false)}
      />

      <AllPricingModal
        visible={allPricingOpen}
        providers={providers}
        syncing={syncing}
        revertingId={revertingId}
        onSync={onSync}
        onOverride={openPricing}
        onRevert={revertModel}
        onClose={() => setAllPricingOpen(false)}
        pricingModal={
          allPricingOpen ? (
            <PricingModal
              model={pricingTarget}
              inPrice={inPrice}
              outPrice={outPrice}
              setInPrice={setInPrice}
              setOutPrice={setOutPrice}
              error={priceError}
              saving={savingPrice}
              onSave={savePricing}
              onClear={clearPricing}
              onClose={() => !savingPrice && setPricingTarget(null)}
            />
          ) : null
        }
      />

      <PricingModal
        model={allPricingOpen ? null : pricingTarget}
        inPrice={inPrice}
        outPrice={outPrice}
        setInPrice={setInPrice}
        setOutPrice={setOutPrice}
        error={priceError}
        saving={savingPrice}
        onSave={savePricing}
        onClear={clearPricing}
        onClose={() => !savingPrice && setPricingTarget(null)}
      />

      <QuotaModal
        provider={quotaProvider}
        budgetsMap={budgetsMap}
        onClose={() => setQuotaProvider(null)}
        onRecord={(key, rec) =>
          setBudgetsMap(prev => ({ ...prev, [key]: rec }))
        }
        onChanged={() =>
          Promise.all([loadBudgets(), loadUsage(0)]).then(() => {})
        }
      />
    </ImageBackground>
  );
};

/* ------------------------------------------------------------------------ */
/* Prompt editor (web's extended editor)                                     */
/* ------------------------------------------------------------------------ */

const PromptEditorModal = ({
  fileKey,
  text,
  badge,
  list,
  onChange,
  onNavigate,
  onReset,
  onClose,
  resetModal,
}: {
  fileKey: string | null;
  text: string;
  badge: React.ReactNode;
  list: string[];
  onChange: (t: string) => void;
  onNavigate: (k: string) => void;
  onReset: () => void;
  onClose: () => void;
  resetModal: React.ReactNode;
}) => {
  const insets = useSafeAreaInsets();
  const idx = fileKey ? list.indexOf(fileKey) : -1;
  // Web editor: S / M / L text size and a Copy button.
  const [size, setSize] = useState<'S' | 'M' | 'L'>('M');
  const fontSize = size === 'S' ? 12 : size === 'L' ? 16 : 14;
  const onCopy = () => {
    if (text) {
      Share.share({ message: text }).catch(() => {});
    }
  };
  return (
    <Modal
      visible={!!fileKey}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[st.editorWrap, { paddingTop: insets.top + scaleWidth(10) }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={st.editorHead}>
          <View style={st.flex1}>
            <Text style={st.promptCat}>
              {fileKey ? getPromptCategory(fileKey) : ''}
            </Text>
            <Text style={st.title} numberOfLines={2}>
              {fileKey ? getPromptTitle(fileKey) : ''}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={st.closeBtn}>
            <Text style={st.closeText}>✕</Text>
          </TouchableOpacity>
        </View>
        <View style={st.editorTools}>
          {idx >= 0 ? (
            <View style={st.navRow}>
              <TouchableOpacity
                disabled={idx <= 0}
                style={[st.navBtn, idx <= 0 && st.disabled]}
                onPress={() => onNavigate(list[idx - 1])}
              >
                <Text style={st.navText}>‹</Text>
              </TouchableOpacity>
              <Text style={st.navCount}>
                {idx + 1} / {list.length}
              </Text>
              <TouchableOpacity
                disabled={idx >= list.length - 1}
                style={[st.navBtn, idx >= list.length - 1 && st.disabled]}
                onPress={() => onNavigate(list[idx + 1])}
              >
                <Text style={st.navText}>›</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View />
          )}
          <View style={st.navRow}>
            {badge}
            <TouchableOpacity style={st.smallBtnGhost} onPress={onReset}>
              <Text style={st.smallBtnGhostText}>Reset</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={[st.editorTools, st.editorTools2]}>
          <View style={st.navRow}>
            {(['S', 'M', 'L'] as const).map(z => (
              <TouchableOpacity
                key={z}
                style={[st.sizeBtn, size === z && st.sizeBtnOn]}
                onPress={() => setSize(z)}
              >
                <Text style={[st.sizeText, size === z && st.sizeTextOn]}>
                  {z}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={st.navRow}>
            <Text style={st.charCount}>{text.length} characters</Text>
            <TouchableOpacity style={st.smallBtnGhost} onPress={onCopy}>
              <Text style={st.smallBtnGhostText}>Copy</Text>
            </TouchableOpacity>
          </View>
        </View>
        <TextInput
          value={text}
          onChangeText={onChange}
          multiline
          textAlignVertical="top"
          placeholder="Enter full prompt instructions here..."
          placeholderTextColor={appColors.gray}
          style={[st.editorInput, { fontSize: scaleWidth(fontSize) }]}
          autoCorrect={false}
          autoCapitalize="none"
        />
        <View
          style={[
            st.editorFoot,
            { paddingBottom: insets.bottom + scaleWidth(12) },
          ]}
        >
          <Text style={st.hint}>
            Edits are kept as a draft. Tap "Save Changes" on the settings screen
            to apply them globally.
          </Text>
          <TouchableOpacity
            activeOpacity={0.9}
            style={st.saveBtn}
            onPress={onClose}
          >
            <Text style={st.saveBtnText}>Done & Return</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
      {resetModal}
    </Modal>
  );
};

/* ------------------------------------------------------------------------ */
/* Monthly usage report (web "Monthly Usage Report" modal)                   */
/* ------------------------------------------------------------------------ */

const UsageReportModal = ({
  visible,
  monthIdx,
  rows,
  loading,
  onMonth,
  onClose,
}: {
  visible: boolean;
  monthIdx: number;
  rows: ProviderUsage[];
  loading: boolean;
  onMonth: (i: number) => void;
  onClose: () => void;
}) => {
  const month = THREE_MONTHS[monthIdx].label;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={st.sheetBackdrop}>
        <View style={st.sheet}>
          <View style={[st.editorHead, st.px0]}>
            <View style={st.flex1}>
              <Text style={st.title}>Monthly Usage Report</Text>
              <Text style={st.subtitle}>
                Summary of AI capacity used by your team this month.
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={st.closeBtn}>
              <Text style={st.closeText}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={st.chipRow}
          >
            {THREE_MONTHS.map((m, i) => (
              <TouchableOpacity
                key={m.label}
                activeOpacity={0.8}
                disabled={loading}
                style={[st.chip, i === monthIdx && st.chipOn]}
                onPress={() => onMonth(i)}
              >
                <Text style={[st.chipText, i === monthIdx && st.chipTextOn]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <Text style={[st.fieldLabel, st.mt12]}>
            MONTHLY ALLOWANCE & CURRENT USAGE
            {loading ? `  ·  Updating ${month}...` : ''}
          </Text>
          <ScrollView style={st.reportList}>
            {loading ? (
              <ActivityIndicator color={appColors.maroon} style={st.mv16} />
            ) : rows.length === 0 ? (
              <Text style={st.emptyText}>
                No model usage records found for {month}.
              </Text>
            ) : (
              rows.map((row: any, i) => {
                const num = (v: any) => (isNaN(Number(v)) ? 0 : Number(v));
                const total = num(
                  row?.total_spent ??
                    row?.budget_spent_usd ??
                    row?.spent_usd ??
                    row?.total_cost_usd ??
                    0,
                );
                const meta = statusMeta(
                  row?.status,
                  row?.statusLabel ?? row?.status_label,
                );
                return (
                  <View key={`${i}`} style={st.reportRow}>
                    <View style={st.rowBetween}>
                      <Text style={[st.blockTitle, st.flex1]} numberOfLines={1}>
                        {row?.provider ||
                          row?.provider_name ||
                          row?.provider_slug}
                      </Text>
                      <Text
                        style={[
                          st.statusBadge,
                          { color: meta.fg, backgroundColor: meta.bg },
                        ]}
                      >
                        {meta.label}
                      </Text>
                    </View>
                    <View style={st.statRow}>
                      <View style={st.stat}>
                        <Text style={st.statLabel}>Sagemaker Spent</Text>
                        <Text style={st.statValue}>
                          {fmtUsd(num(row?.sagemaker_spent ?? 0))}
                        </Text>
                      </View>
                      <View style={st.stat}>
                        <Text style={st.statLabel}>Chatbot Spent</Text>
                        <Text style={st.statValue}>
                          {fmtUsd(num(row?.chatbot_spent ?? 0))}
                        </Text>
                      </View>
                      <View style={st.stat}>
                        <Text style={st.statLabel}>Total Spent</Text>
                        <Text style={st.statValue}>{fmtUsd(total)}</Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
          <Text style={[st.hint, st.mt12]}>
            Monthly billing period for {month}
          </Text>
          <TouchableOpacity
            activeOpacity={0.9}
            style={[st.saveBtn, st.mt12]}
            onPress={onClose}
          >
            <Text style={st.saveBtnText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

/* ------------------------------------------------------------------------ */
/* All pricing (web "All Pricing" modal)                                     */
/* ------------------------------------------------------------------------ */

const AllPricingModal = ({
  visible,
  providers,
  syncing,
  revertingId,
  onSync,
  onOverride,
  onRevert,
  onClose,
  pricingModal,
}: {
  visible: boolean;
  providers: LlmProvider[];
  syncing: boolean;
  revertingId: string | null;
  onSync: () => void;
  onOverride: (m: LlmModel) => void;
  onRevert: (m: LlmModel) => void;
  onClose: () => void;
  pricingModal: React.ReactNode;
}) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View
        style={[st.editorWrap, { paddingTop: insets.top + scaleWidth(10) }]}
      >
        <View style={st.editorHead}>
          <View style={st.flex1}>
            <Text style={st.title}>All Model Pricing</Text>
            <Text style={st.subtitle}>USD per 1M tokens</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={st.closeBtn}>
            <Text style={st.closeText}>✕</Text>
          </TouchableOpacity>
        </View>
        <View style={st.px16}>
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={syncing}
            style={st.outlineBtn}
            onPress={onSync}
          >
            {syncing ? (
              <ActivityIndicator size="small" color={appColors.maroon} />
            ) : null}
            <Text style={st.outlineBtnText}>
              {syncing ? 'Syncing...' : '↻  Sync Pricing'}
            </Text>
          </TouchableOpacity>
        </View>
        <ScrollView
          contentContainerStyle={[
            st.px16,
            { paddingBottom: insets.bottom + scaleWidth(24) },
          ]}
        >
          {providers.map(prov => (
            <View key={prov.provider_id} style={st.mt16}>
              <Text style={st.blockTitle}>{prov.provider_name}</Text>
              {(prov.models ?? []).length === 0 ? (
                <Text style={st.empty}>No active models</Text>
              ) : (
                (prov.models ?? []).map(m => {
                  const pr = getModelPricing(m);
                  const id = String(m.id ?? m.model_name);
                  const updated = formatUpdatedAt(m.price_updated_at);
                  return (
                    <View key={id} style={st.reportRow}>
                      <Text style={st.optionTextOn} numberOfLines={1}>
                        {m.display_name || m.model_name}
                      </Text>
                      <Text style={st.costText}>
                        In {formatTokenCost(pr?.inputCost ?? null)} · Out{' '}
                        {formatTokenCost(pr?.outputCost ?? null)}
                      </Text>
                      <View style={st.badgeRow}>
                        {m.is_manual_override ? (
                          <View style={[st.badge, st.overrideBadge]}>
                            <Image source={icLock} style={st.badgeIcon} />
                            <Text style={st.overrideText}>Manual Override</Text>
                          </View>
                        ) : (
                          <Text style={st.mutedBadge}>Source: System</Text>
                        )}
                        {m.has_source_discrepancy ? (
                          <Text style={st.warnBadge}>⚠ Sources differ</Text>
                        ) : null}
                      </View>
                      {updated ? (
                        <Text style={st.updated}>Last updated {updated}</Text>
                      ) : null}
                      <View style={st.actionRow}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={st.smallBtn}
                          onPress={() => onOverride(m)}
                        >
                          <Text style={st.smallBtnText}>Override</Text>
                        </TouchableOpacity>
                        {m.is_manual_override ? (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            disabled={!!revertingId}
                            style={[
                              st.smallBtnGhost,
                              !!revertingId && st.disabled,
                            ]}
                            onPress={() => onRevert(m)}
                          >
                            {revertingId === id ? (
                              <ActivityIndicator
                                size="small"
                                color={appColors.maroon}
                              />
                            ) : (
                              <Text style={st.smallBtnGhostText}>Revert</Text>
                            )}
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          ))}
        </ScrollView>
      </View>
      {pricingModal}
    </Modal>
  );
};

/* ------------------------------------------------------------------------ */
/* Pricing override sheet                                                    */
/* ------------------------------------------------------------------------ */

const PricingModal = ({
  model,
  inPrice,
  outPrice,
  setInPrice,
  setOutPrice,
  error,
  saving,
  onSave,
  onClear,
  onClose,
}: {
  model: LlmModel | null;
  inPrice: string;
  outPrice: string;
  setInPrice: (v: string) => void;
  setOutPrice: (v: string) => void;
  error: string;
  saving: boolean;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
}) => (
  <Modal
    visible={!!model}
    transparent
    animationType="slide"
    onRequestClose={onClose}
  >
    <KeyboardAvoidingView
      style={st.sheetBackdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={st.sheet}>
        <View style={[st.editorHead, st.px0]}>
          <View style={st.flex1}>
            <Text style={st.title}>Edit Model Pricing</Text>
            <Text style={st.subtitle}>
              {model?.display_name || model?.model_name} · USD per 1M tokens
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={st.closeBtn}>
            <Text style={st.closeText}>✕</Text>
          </TouchableOpacity>
        </View>
        <Text style={st.fieldLabel}>Input price (reading text)</Text>
        <TextInput
          value={inPrice}
          onChangeText={setInPrice}
          keyboardType="decimal-pad"
          placeholder="e.g. 3.00"
          placeholderTextColor={appColors.gray}
          style={st.input}
        />
        <Text style={[st.fieldLabel, st.mt12]}>Output price (AI replies)</Text>
        <TextInput
          value={outPrice}
          onChangeText={setOutPrice}
          keyboardType="decimal-pad"
          placeholder="e.g. 15.00"
          placeholderTextColor={appColors.gray}
          style={st.input}
        />
        {error ? <Text style={st.error}>{error}</Text> : null}
        <View style={[st.actionRow, st.mt16]}>
          {model?.is_manual_override ? (
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={saving}
              style={st.smallBtnGhost}
              onPress={onClear}
            >
              <Text style={st.smallBtnGhostText}>Revert to Auto</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            activeOpacity={0.9}
            disabled={saving}
            style={[st.saveBtn, st.flex1, saving && st.disabled]}
            onPress={onSave}
          >
            {saving ? <ActivityIndicator color={appColors.white} /> : null}
            <Text style={st.saveBtnText}>
              {saving ? 'Saving...' : 'Save Override'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>
);

/* ------------------------------------------------------------------------ */
/* Provider quota (budget) sheet                                             */
/* ------------------------------------------------------------------------ */

type DeleteTarget = { budgetId?: number | string; isScheduled: boolean };

const QuotaModal = ({
  provider,
  budgetsMap,
  onClose,
  onRecord,
  onChanged,
}: {
  provider: any | null;
  budgetsMap: Record<string, any>;
  onClose: () => void;
  onRecord: (key: string, rec: any) => void;
  onChanged: () => Promise<void>;
}) => {
  const key = provider ? getProviderQuotaKey(provider) : '';
  const record = (key && budgetsMap[key]) || provider || null;
  const active = extractActiveBudget(record);
  const scheduled: any[] = Array.isArray(record?.scheduled_budgets)
    ? record.scheduled_budgets
    : [];
  const name = getProviderDisplayName(provider);

  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [budget, setBudget] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchOne = useCallback(async () => {
    if (!provider) {
      return;
    }
    const slug = provider.provider_slug || getProviderQuotaKey(provider);
    if (!slug && !provider.provider_id) {
      return;
    }
    setLoading(true);
    try {
      const res: any = await getProviderBudget({
        provider_slug: slug || undefined,
        provider_id: provider.provider_id,
      });
      if (res?.success && res?.data) {
        const k =
          getProviderQuotaKey(res.data) || getProviderQuotaKey(provider);
        if (k) {
          onRecord(k, res.data);
        }
      }
    } catch {
      /* the web only logs this */
    } finally {
      setLoading(false);
    }
  }, [provider, onRecord]);

  useEffect(() => {
    if (provider) {
      setUpdating(false);
      setBudget('');
      setStart('');
      setEnd('');
      setError('');
      setDeleteTarget(null);
      fetchOne();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider]);

  const startUpdate = () => {
    if (!active) {
      return;
    }
    setBudget(String(active.budgetUsd ?? ''));
    setStart(active.startDate || '');
    setEnd(active.endDate || '');
    setError('');
    setUpdating(true);
  };
  const cancelUpdate = () => {
    setUpdating(false);
    setBudget('');
    setStart('');
    setEnd('');
    setError('');
  };

  const locked = !!active && !updating;

  const submit = async () => {
    if (!provider || !key || submitting) {
      return;
    }
    if (locked) {
      setError(
        'A quota is already set for this provider. Delete the existing quota before adding a new one, or tap Update to modify it.',
      );
      return;
    }
    const amount = Number(budget);
    if (!budget || isNaN(amount) || amount <= 0) {
      setError('Please enter a valid budget greater than $0.00 USD.');
      return;
    }
    if (!start || !end) {
      setError('Please select both a start date and an end date.');
      return;
    }
    if (!DATE_RE.test(start) || !DATE_RE.test(end)) {
      setError('Please enter dates as YYYY-MM-DD.');
      return;
    }
    if (end < start) {
      setError('End date must be on or after the start date.');
      return;
    }
    const isUpdate = !!active && updating;
    const slug = record?.provider_slug || provider?.provider_slug || key;
    const provId = record?.provider_id || provider?.provider_id;
    const payload = {
      ...(isUpdate && active?.budgetId ? { budget_id: active.budgetId } : {}),
      ...(slug ? { provider_slug: slug } : {}),
      ...(provId ? { provider_id: provId } : {}),
      monthly_budget_usd: Number(amount.toFixed(2)),
      start_date: start,
      end_date: end,
    };
    setSubmitting(true);
    setError('');
    try {
      const res: any = isUpdate
        ? await updateBudget(payload)
        : await createBudget(payload);
      if (res?.success) {
        if (res?.data) {
          onRecord(key, res.data);
        }
        await onChanged();
        cancelUpdate();
        const created = res?.data?.action_taken === 'created' || !isUpdate;
        notify(
          res?.message || `Quota ${created ? 'set' : 'updated'} for ${name}.`,
        );
      } else {
        const msg = res?.error || 'Failed to save provider budget.';
        setError(msg);
        notify(msg);
      }
    } catch (e) {
      const msg = errText(e, 'Failed to save provider budget.');
      setError(msg);
      notify(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const doDelete = async () => {
    if (!deleteTarget || !key || deleting) {
      return;
    }
    const slug = record?.provider_slug || provider?.provider_slug || key;
    setDeleting(true);
    try {
      const res: any = await deleteBudget(
        deleteTarget.budgetId
          ? { budget_id: deleteTarget.budgetId }
          : { provider_slug: slug },
      );
      if (res?.success) {
        await Promise.all([onChanged(), fetchOne()]);
        if (!deleteTarget.isScheduled) {
          cancelUpdate();
        }
        setDeleteTarget(null);
        notify(res?.message || `Quota deleted for ${name}.`);
      } else {
        notify(res?.error || 'Failed to delete quota.');
      }
    } catch (e) {
      notify(errText(e, 'Failed to delete quota.'));
    } finally {
      setDeleting(false);
    }
  };

  const meta = active ? statusMeta(active.status, active.statusLabel) : null;

  return (
    <Modal
      visible={!!provider}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={st.sheetBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[st.sheet, st.sheetTall]}>
          <View style={[st.editorHead, st.px0]}>
            <View style={st.flex1}>
              <Text style={st.title}>Provider Quota</Text>
              <Text style={st.subtitle}>{name}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={st.closeBtn}>
              <Text style={st.closeText}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {loading && !active ? (
              <View style={st.rowCenter}>
                <ActivityIndicator color={appColors.maroon} />
                <Text style={st.hint}> Loading current quota details...</Text>
              </View>
            ) : active ? (
              <View style={st.block}>
                <View style={st.rowBetween}>
                  <Text style={st.blockTitle}>Current Quota</Text>
                  {meta ? (
                    <Text
                      style={[
                        st.statusBadge,
                        { color: meta.fg, backgroundColor: meta.bg },
                      ]}
                    >
                      {meta.label}
                    </Text>
                  ) : null}
                </View>
                <View style={st.statRow}>
                  <View style={st.stat}>
                    <Text style={st.statLabel}>Budget Limit (USD)</Text>
                    <Text style={st.statValue}>{fmtUsd(active.budgetUsd)}</Text>
                  </View>
                  <View style={[st.stat, st.flex2]}>
                    <Text style={st.statLabel}>Date Range</Text>
                    <Text style={st.statValue}>
                      {formatQuotaDate(active.startDate)} –{' '}
                      {formatQuotaDate(active.endDate)}
                    </Text>
                  </View>
                </View>
                <Text style={[st.statLabel, st.mt12]}>
                  Current Spend vs. Budget
                </Text>
                <View style={st.barRow}>
                  <View style={st.barTrack}>
                    <View
                      style={[
                        st.barFill,
                        {
                          width: `${Math.min(
                            100,
                            Math.round(active.usagePct),
                          )}%`,
                          backgroundColor: meta?.bar,
                        },
                      ]}
                    />
                  </View>
                  <Text style={st.barPct}>
                    {Math.min(100, Math.round(active.usagePct))}%
                  </Text>
                </View>
                <Text style={st.statSub}>
                  {fmtUsd(active.spentUsd)} spent ·{' '}
                  {fmtUsd(active.remainingUsd)} left
                </Text>
                {!updating ? (
                  <View style={[st.actionRow, st.mt12]}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={st.smallBtn}
                      onPress={startUpdate}
                    >
                      <Text style={st.smallBtnText}>Update</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={st.dangerGhost}
                      onPress={() =>
                        setDeleteTarget({
                          budgetId: active.budgetId,
                          isScheduled: false,
                        })
                      }
                    >
                      <Image source={icTrash} style={st.dangerIcon} />
                      <Text style={st.dangerGhostText}>Delete Quota</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={st.emptyBox}>
                <Text style={st.emptyTitle}>No Current Quota</Text>
                <Text style={st.emptyText}>
                  You haven't set any quota, or the existing one might be
                  exhausted. Set a budget and date range below to configure a
                  new quota.
                </Text>
              </View>
            )}

            {scheduled.length > 0 ? (
              <View style={st.block}>
                <View style={st.rowBetween}>
                  <Text style={st.blockTitle}>Scheduled Budgets</Text>
                  <Text style={st.pill}>{scheduled.length} upcoming</Text>
                </View>
                {scheduled.map(sb => (
                  <View key={String(sb.budget_id)} style={st.schedRow}>
                    <View style={st.flex1}>
                      <Text style={st.statValue}>
                        {fmtUsd(Number(sb.monthly_budget_usd || 0))} USD
                      </Text>
                      <Text style={st.statSub}>
                        {formatQuotaDate(sb.start_date)} –{' '}
                        {formatQuotaDate(sb.end_date)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      disabled={deleting}
                      onPress={() =>
                        setDeleteTarget({
                          budgetId: sb.budget_id,
                          isScheduled: true,
                        })
                      }
                    >
                      <Image source={icTrash} style={st.dangerIcon} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : null}

            {locked ? (
              <Text style={st.hint}>
                A quota is already configured for {name}. Delete the existing
                quota above before adding a new one, or tap Update to modify it.
              </Text>
            ) : (
              <View style={st.block}>
                <Text style={st.fieldLabel}>Monthly Budget (USD)</Text>
                <TextInput
                  value={budget}
                  onChangeText={setBudget}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 250.00"
                  placeholderTextColor={appColors.gray}
                  style={st.input}
                />
                <View style={[st.statRow, st.mt12]}>
                  <View style={st.flex1}>
                    <Text style={st.fieldLabel}>Start Date</Text>
                    <TextInput
                      value={start}
                      onChangeText={setStart}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={appColors.gray}
                      keyboardType="numbers-and-punctuation"
                      maxLength={10}
                      style={st.input}
                    />
                  </View>
                  <View style={st.gap} />
                  <View style={st.flex1}>
                    <Text style={st.fieldLabel}>End Date</Text>
                    <TextInput
                      value={end}
                      onChangeText={setEnd}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={appColors.gray}
                      keyboardType="numbers-and-punctuation"
                      maxLength={10}
                      style={st.input}
                    />
                  </View>
                </View>
                {error ? <Text style={st.error}>{error}</Text> : null}
                <View style={[st.actionRow, st.mt16]}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={st.smallBtnGhost}
                    onPress={updating ? cancelUpdate : onClose}
                  >
                    <Text style={st.smallBtnGhostText}>
                      {updating ? 'Cancel Update' : 'Close'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    disabled={submitting}
                    style={[st.saveBtn, st.flex1, submitting && st.disabled]}
                    onPress={submit}
                  >
                    {submitting ? (
                      <ActivityIndicator color={appColors.white} />
                    ) : null}
                    <Text style={st.saveBtnText}>
                      {submitting
                        ? updating
                          ? 'Updating...'
                          : 'Saving...'
                        : updating
                        ? 'Update Quota'
                        : 'Set Quota'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <ConfirmModal
        visible={!!deleteTarget}
        title={`Delete ${
          deleteTarget?.isScheduled ? 'Scheduled ' : 'Provider '
        }Quota?`}
        message={`This removes the ${
          deleteTarget?.isScheduled ? 'scheduled ' : ''
        }quota for ${name}.`}
        confirmLabel="Delete Quota"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Modal>
  );
};

/* ------------------------------------------------------------------------ */

const shadow = {
  shadowColor: '#3d2014',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

const st = StyleSheet.create({
  charCount: {
    ...typography(400, 12, 'gray'),
    marginTop: scaleWidth(6),
  },
  editorTools2: { marginTop: 0 },
  sizeBtn: {
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
    borderRadius: scaleWidth(8),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    marginRight: scaleWidth(6),
  },
  sizeBtnOn: {
    backgroundColor: appColors.maroon,
    borderColor: appColors.maroon,
  },
  sizeText: { ...typography(600, 12, 'black') },
  sizeTextOn: { color: appColors.white },
  monthLabel: { ...typography(600, 13, 'black') },
  reportList: { maxHeight: scaleWidth(380), marginTop: scaleWidth(8) },
  reportRow: {
    paddingVertical: scaleWidth(10),
    borderBottomWidth: 1,
    borderBottomColor: appColors.inputBorder,
  },
  px16: { paddingHorizontal: scaleWidth(16) },
  bg: { flex: 1, backgroundColor: appColors.background },
  top: { paddingHorizontal: scaleWidth(20) },
  scroll: { paddingHorizontal: scaleWidth(20), paddingTop: scaleWidth(4) },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(14),
  },
  backBtn: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  backBtnPlaceholder: { width: scaleWidth(44), height: scaleWidth(44) },
  backIcon: {
    width: scaleWidth(17),
    height: scaleWidth(17),
    tintColor: appColors.coffeeDark,
    transform: [{ scaleX: -1 }],
  },
  headerTitle: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(12),
    padding: scaleWidth(4),
    marginBottom: scaleWidth(12),
    ...shadow,
  },
  tab: {
    flex: 1,
    paddingVertical: scaleWidth(9),
    borderRadius: scaleWidth(9),
    alignItems: 'center',
  },
  tabOn: { backgroundColor: appColors.maroon },
  tabText: { ...typography(500, 12, 'coffeeLight') },
  tabTextOn: { color: appColors.white },
  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(20),
    padding: scaleWidth(18),
    marginBottom: scaleWidth(16),
    ...shadow,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { ...typography(700, 16, 'coffeeDark'), fontWeight: '700' },
  subtitle: { ...typography('regular', 12, 'gray'), marginTop: scaleWidth(4) },
  block: {
    borderWidth: 1,
    borderColor: '#EDE8E3',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(14),
    marginTop: scaleWidth(14),
  },
  blockTitle: { ...typography(600, 14, 'coffeeDark') },
  blockDesc: {
    ...typography('regular', 12, 'gray'),
    marginTop: scaleWidth(4),
    lineHeight: scaleWidth(17),
  },
  label: {
    ...typography(500, 12, 'coffeeLight'),
    marginTop: scaleWidth(12),
    marginBottom: scaleWidth(6),
  },
  chipRow: { gap: scaleWidth(8), paddingVertical: scaleWidth(4) },
  chip: {
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(7),
    borderRadius: scaleWidth(18),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    backgroundColor: appColors.white,
  },
  chipOn: { backgroundColor: appColors.maroon, borderColor: appColors.maroon },
  chipText: { ...typography(500, 12, 'coffeeDark') },
  chipTextOn: { color: appColors.white },
  optionList: {
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    overflow: 'hidden',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(11),
    borderBottomWidth: 1,
    borderBottomColor: '#F4F0EC',
  },
  radio: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    borderRadius: scaleWidth(9),
    borderWidth: 1.5,
    borderColor: appColors.lightGray,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(10),
  },
  radioOn: { borderColor: appColors.maroon },
  radioDot: {
    width: scaleWidth(9),
    height: scaleWidth(9),
    borderRadius: scaleWidth(5),
    backgroundColor: appColors.maroon,
  },
  optionText: { flex: 1, ...typography('regular', 13, 'coffeeDark') },
  optionTextOn: { ...typography(600, 13, 'maroon') },
  optionLock: {
    width: scaleWidth(12),
    height: scaleWidth(12),
    tintColor: appColors.maroonLink,
  },
  costBox: {
    marginTop: scaleWidth(12),
    backgroundColor: '#FAF7F5',
    borderRadius: scaleWidth(10),
    padding: scaleWidth(12),
  },
  costText: {
    ...typography('regular', 12, 'coffeeDark'),
    lineHeight: scaleWidth(18),
  },
  costStrong: { ...typography(600, 12, 'maroon') },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scaleWidth(6),
    marginTop: scaleWidth(8),
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
  },
  badgeIcon: {
    width: scaleWidth(10),
    height: scaleWidth(10),
    tintColor: appColors.maroonLink,
    marginRight: scaleWidth(4),
  },
  overrideBadge: { backgroundColor: '#FBEAEA' },
  overrideText: { ...typography(500, 10, 'maroonLink') },
  mutedBadge: {
    ...typography(500, 10, 'gray'),
    backgroundColor: '#F3F4F6',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
  },
  warnBadge: {
    ...typography(500, 10),
    color: '#92400E',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
  },
  sourceBox: { marginTop: scaleWidth(8) },
  sourceLine: { ...typography('regular', 11, 'coffeeLight') },
  updated: { ...typography('regular', 10, 'gray'), marginTop: scaleWidth(6) },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: scaleWidth(10),
  },
  linkIcon: {
    width: scaleWidth(12),
    height: scaleWidth(12),
    tintColor: appColors.maroonLink,
    marginRight: scaleWidth(5),
  },
  linkText: { ...typography(600, 12, 'maroonLink') },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scaleWidth(6),
    borderWidth: 1,
    borderColor: '#EADFD7',
    backgroundColor: '#FAF0EA',
    borderRadius: scaleWidth(10),
    paddingVertical: scaleWidth(9),
    paddingHorizontal: scaleWidth(14),
    marginTop: scaleWidth(12),
  },
  outlineBtnText: { ...typography(600, 12, 'maroon') },
  emptyBox: { alignItems: 'center', paddingVertical: scaleWidth(18) },
  emptyTitle: { ...typography(600, 13, 'coffeeDark'), textAlign: 'center' },
  emptyText: {
    ...typography('regular', 12, 'gray'),
    textAlign: 'center',
    marginTop: scaleWidth(4),
  },
  empty: {
    ...typography('regular', 12, 'gray'),
    paddingVertical: scaleWidth(8),
  },
  note: {
    backgroundColor: '#FAF7F5',
    borderRadius: scaleWidth(10),
    padding: scaleWidth(12),
    marginTop: scaleWidth(12),
    marginBottom: scaleWidth(16),
  },
  noteText: {
    ...typography('regular', 12, 'maroon'),
    lineHeight: scaleWidth(17),
  },
  noteStrong: { ...typography(600, 12, 'maroon') },
  fieldHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: scaleWidth(6),
    marginBottom: scaleWidth(8),
  },
  fieldLabel: {
    ...typography(500, 12, 'coffeeDark'),
    marginBottom: scaleWidth(6),
  },
  pill: {
    ...typography(500, 10, 'maroon'),
    backgroundColor: '#FAF7F5',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
  },
  pillMuted: {
    ...typography(500, 10, 'gray'),
    backgroundColor: '#F3F4F6',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: scaleWidth(10) },
  stepBtn: {
    width: scaleWidth(44),
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { ...typography(600, 20, 'maroon') },
  stepInputWrap: {
    flex: 1,
    height: scaleWidth(44),
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(12),
  },
  inputInvalid: { borderColor: appColors.error, backgroundColor: '#FFF5F5' },
  stepInput: {
    flex: 1,
    ...typography(600, 15, 'coffeeDark'),
    paddingVertical: 0,
  },
  stepUnit: { ...typography('regular', 12, 'gray') },
  error: { ...typography(500, 12, 'error'), marginTop: scaleWidth(6) },
  hint: {
    ...typography('regular', 11, 'gray'),
    marginTop: scaleWidth(6),
    lineHeight: scaleWidth(16),
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#F6F1EC',
    borderRadius: scaleWidth(10),
    padding: scaleWidth(3),
    marginTop: scaleWidth(12),
  },
  segBtn: {
    flex: 1,
    paddingVertical: scaleWidth(8),
    alignItems: 'center',
    borderRadius: scaleWidth(8),
  },
  segBtnOn: { backgroundColor: appColors.white, ...shadow },
  segText: { ...typography(500, 12, 'gray') },
  segTextOn: { color: appColors.maroon },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: scaleWidth(8),
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: scaleWidth(16),
  },
  preview: {
    ...typography('regular', 12, 'coffeeLight'),
    lineHeight: scaleWidth(18),
    backgroundColor: '#FAF9F8',
    borderRadius: scaleWidth(10),
    padding: scaleWidth(12),
    marginTop: scaleWidth(10),
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scaleWidth(10),
    marginTop: scaleWidth(10),
  },
  smallBtn: {
    backgroundColor: appColors.maroon,
    borderRadius: scaleWidth(10),
    paddingVertical: scaleWidth(9),
    paddingHorizontal: scaleWidth(14),
  },
  smallBtnText: { ...typography(600, 12, 'white') },
  smallBtnGhost: {
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(10),
    paddingVertical: scaleWidth(9),
    paddingHorizontal: scaleWidth(14),
  },
  smallBtnGhostText: { ...typography(600, 12, 'coffeeDark') },
  dangerGhost: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: scaleWidth(10),
    paddingVertical: scaleWidth(9),
    paddingHorizontal: scaleWidth(14),
  },
  dangerGhostText: { ...typography(600, 12, 'error') },
  dangerIcon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.error,
    marginRight: scaleWidth(4),
  },
  draftBadge: {
    ...typography(500, 10),
    color: '#92400E',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
  },
  customBadge: {
    ...typography(500, 10, 'maroon'),
    backgroundColor: '#FAF0EA',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: scaleWidth(44),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(12),
    marginTop: scaleWidth(12),
    marginBottom: scaleWidth(8),
  },
  searchIcon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.gray,
    marginRight: scaleWidth(8),
  },
  searchInput: {
    flex: 1,
    ...typography('regular', 13, 'coffeeDark'),
    paddingVertical: 0,
  },
  clear: { ...typography(500, 14, 'gray'), paddingHorizontal: scaleWidth(4) },
  promptCard: {
    borderWidth: 1,
    borderColor: '#EDE8E3',
    borderRadius: scaleWidth(12),
    padding: scaleWidth(12),
    marginBottom: scaleWidth(10),
  },
  promptCat: {
    ...typography(500, 10, 'maroonLink'),
    textTransform: 'uppercase',
  },
  promptTitle: {
    ...typography(600, 13, 'coffeeDark'),
    marginTop: scaleWidth(4),
  },
  promptPreview: {
    ...typography('regular', 11, 'gray'),
    marginTop: scaleWidth(4),
    lineHeight: scaleWidth(16),
  },
  usageCard: {
    borderWidth: 1,
    borderColor: '#EDE8E3',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(14),
    marginTop: scaleWidth(12),
  },
  quotaBtn: {
    ...typography(500, 11, 'maroon'),
    backgroundColor: '#FAF0EA',
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
    borderRadius: scaleWidth(8),
    overflow: 'hidden',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scaleWidth(10),
    marginTop: scaleWidth(10),
  },
  barTrack: {
    flex: 1,
    height: scaleWidth(8),
    borderRadius: scaleWidth(4),
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: scaleWidth(4) },
  barPct: { ...typography(600, 12, 'coffeeDark') },
  statRow: { flexDirection: 'row', marginTop: scaleWidth(10) },
  stat: { flex: 1, paddingRight: scaleWidth(6) },
  statLabel: { ...typography('regular', 10, 'gray') },
  statValue: { ...typography(600, 12, 'coffeeDark'), marginTop: scaleWidth(2) },
  statSub: { ...typography('regular', 10, 'gray'), marginTop: scaleWidth(2) },
  statusBadge: {
    ...typography(500, 10),
    alignSelf: 'flex-start',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(3),
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
    marginTop: scaleWidth(2),
  },
  quotaLine: {
    ...typography(500, 11, 'maroon'),
    marginTop: scaleWidth(10),
    paddingTop: scaleWidth(8),
    borderTopWidth: 1,
    borderTopColor: '#F3EFEA',
  },
  schedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF9F8',
    borderRadius: scaleWidth(10),
    padding: scaleWidth(10),
    marginTop: scaleWidth(8),
  },
  saveBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: scaleWidth(20),
    paddingTop: scaleWidth(10),
    backgroundColor: appColors.background,
    borderTopWidth: 1,
    borderTopColor: '#EDE6DA',
  },
  saveHint: {
    ...typography(500, 11, 'warning'),
    textAlign: 'center',
    marginBottom: scaleWidth(6),
  },
  saveBtn: {
    flexDirection: 'row',
    gap: scaleWidth(8),
    height: scaleWidth(50),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: scaleWidth(16),
  },
  saveBtnText: { ...typography(600, 15, 'white') },
  disabled: { opacity: 0.5 },
  editorWrap: { flex: 1, backgroundColor: appColors.background },
  editorHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: scaleWidth(20),
    marginBottom: scaleWidth(12),
  },
  closeBtn: {
    width: scaleWidth(36),
    height: scaleWidth(36),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: scaleWidth(10),
    ...shadow,
  },
  closeText: { ...typography(600, 14, 'coffeeDark') },
  editorTools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: scaleWidth(20),
    marginBottom: scaleWidth(10),
  },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: scaleWidth(8) },
  navBtn: {
    width: scaleWidth(34),
    height: scaleWidth(34),
    borderRadius: scaleWidth(10),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: appColors.white,
  },
  navText: { ...typography(600, 18, 'coffeeDark') },
  navCount: { ...typography(500, 12, 'gray') },
  editorInput: {
    flex: 1,
    marginHorizontal: scaleWidth(20),
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(14),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    padding: scaleWidth(14),
    ...typography('regular', 13, 'coffeeDark'),
    lineHeight: scaleWidth(19),
  },
  editorFoot: { paddingHorizontal: scaleWidth(20), paddingTop: scaleWidth(6) },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(20,10,8,0.45)',
  },
  sheet: {
    backgroundColor: appColors.white,
    borderTopLeftRadius: scaleWidth(22),
    borderTopRightRadius: scaleWidth(22),
    paddingTop: scaleWidth(18),
    paddingHorizontal: scaleWidth(20),
    paddingBottom: scaleWidth(30),
  },
  sheetTall: { maxHeight: '88%' },
  input: {
    height: scaleWidth(46),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(12),
    ...typography('regular', 14, 'coffeeDark'),
  },
  flex1: { flex: 1 },
  px0: { paddingHorizontal: 0 },
  flex2: { flex: 2 },
  gap: { width: scaleWidth(10) },
  mt12: { marginTop: scaleWidth(12) },
  mt16: { marginTop: scaleWidth(16) },
  mt20: { marginTop: scaleWidth(20) },
  mb12: { marginBottom: scaleWidth(12) },
  mv16: { marginVertical: scaleWidth(16) },
  mv40: { marginVertical: scaleWidth(40) },
});
