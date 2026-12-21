import api from './api';
import {ENV} from '../static';

// NYC service client: same endpoints and payloads as the web's
// advancedSearchService.js (+ getNycSearchedStatus / seedChatbotIndex).
// The web calls these on the main API base with the Cognito Bearer + X-Access-
// Token headers; the app's `api` client already adds both, refreshes on 401
// and unwraps `response.data`, so each call resolves to the web's `res.data`.

const post = <T = any>(path: string, body?: unknown): Promise<T> =>
  api.post(path, body ?? {}) as unknown as Promise<T>;
const get = <T = any>(path: string, params?: Record<string, unknown>): Promise<T> =>
  api.get(path, {params: params ?? {}}) as unknown as Promise<T>;

/* ------------------------------ Boroughs ------------------------------ */

export type BoroCode = '1' | '2' | '3' | '4' | '5';

export const BOROUGHS: {id: BoroCode; label: string}[] = [
  {id: '1', label: 'Manhattan'},
  {id: '2', label: 'Bronx'},
  {id: '3', label: 'Brooklyn'},
  {id: '4', label: 'Queens'},
  {id: '5', label: 'Staten Island'},
];

// Results/history use numeric codes or two-letter ones (web BOROUGH_MAP).
const BOROUGH_NAME: Record<string, string> = {
  '1': 'Manhattan',
  '2': 'Bronx',
  '3': 'Brooklyn',
  '4': 'Queens',
  '5': 'Staten Island',
  MN: 'Manhattan',
  BX: 'Bronx',
  BK: 'Brooklyn',
  QN: 'Queens',
  SI: 'Staten Island',
};
export const boroughName = (code?: string | number | null): string =>
  code === null || code === undefined || code === ''
    ? 'N/A'
    : BOROUGH_NAME[String(code)] ?? String(code);

/* --------------------------- Response helpers -------------------------- */

export type NycPagination = {
  current_page: number;
  per_page: number;
  total_count: number;
};

// Same shape adapter as the web (AdvancedSearch/index.jsx, ny-search.jsx):
// {data:{data:[], pagination, total_count}} | {data:[]} | [].
export const extractNycResults = <T = any>(
  res: any,
  page = 1,
): {results: T[]; pagination: NycPagination} => {
  if (Array.isArray(res?.data?.data)) {
    const p = res.data.pagination;
    return {
      results: res.data.data,
      pagination: {
        current_page: p?.current_page || page,
        per_page: p?.per_page || 20,
        total_count: res.data.total_count || (p ? 0 : res.data.data.length),
      },
    };
  }
  const list: T[] = Array.isArray(res?.data)
    ? res.data
    : Array.isArray(res)
    ? res
    : [];
  return {
    results: list,
    pagination: {current_page: page, per_page: 20, total_count: list.length},
  };
};

/* ------------------------------- Search ------------------------------- */

// Quick / advanced search by address. Web: {address, boro, current_page}.
export const searchByAddress = (payload: {
  address: string;
  boro: BoroCode | string;
  current_page?: number;
}) => post('/api/search/address_new', payload);

// Address autocomplete: {address_name, boro} → {data: [...]} | [...].
export const getNycAddressSuggestions = (params: {
  address_name: string;
  boro: BoroCode | string;
}) => get('/api/search/add-search-suggestion', params);

export const searchByStreet = (payload: {
  boro: BoroCode | string;
  streetName: string;
  current_page?: number;
}) => post('/api/search/street_new', payload);

export const getStreetSuggestions = (params: {
  street_name: string;
  boro: BoroCode | string;
}) => get('/api/search/street-search-suggestion', params);

export const searchByBBL = (payload: {
  boro: BoroCode | string;
  block: string;
  lot: string;
  current_page?: number;
}) => post('/api/search/boro_block_lot_new', payload);

// Dates are formatted by the caller exactly like the web forms
// (formatDateForPayload); boro '' = all boroughs.
export const searchByPartyName = (payload: {
  name: string;
  class_code_description: string;
  boro: BoroCode | '' | string;
  startDate: string;
  endDate: string;
  current_page?: number;
}) => post('/api/acris-search/party_name', payload);

export const searchByDocumentType = (payload: {
  docType: string;
  boro: BoroCode | '' | string;
  startDate: string;
  endDate: string;
  current_page?: number;
}) => post('/api/search/document_type', payload);

export const searchByZipcode = (payload: {
  boro: BoroCode | string;
  zipcodes: string;
  bldClasses: string;
  current_page?: number;
}) => post('/api/search/zipcode_new', payload);

/* ------------------------ Property + report --------------------------- */

// Web key spellings kept as-is (isGenratedfromDoc, isRegenrating).
export type NycLotRef = {
  boro: BoroCode | string;
  block: string | number;
  lot: string | number;
  isGenratedfromDoc?: boolean;
};

export const getNycPropertyDetails = (payload: NycLotRef) =>
  post('/api/property/single_details', payload);

// Generate (and charge for) a NYC report → {data: {searchId, url}}.
export const generateNycReport = (
  payload: NycLotRef & {isRegenrating?: boolean},
) => post('/report/generate-nyc-report-and-charge', payload);

// Report status poll (web every 15s): {status, zip_url | download_link}.
export const getNycSearchedStatus = (searchId: string) =>
  get('/search-history-by-search-id', {searchId});

// NY search history of the signed-in user.
export const getNycSearchHistory = (params?: Record<string, unknown>) =>
  get('/search-nyc-searched-properties-by-user', params);

/* ------------------------------ Chatbot ------------------------------- */

// Feed a finished NYC report into the NY chatbot index (web seedChatbotIndex;
// called only after a report finishes generating).
export const seedNycChatbotIndex = (payload: Record<string, unknown>) =>
  post(`${ENV.chatbotBaseUrl}/index`, payload);
