import axios from 'axios';
import api from './api';
import {ADDRESS_LOOKUP_API_URL} from '../static';

export type AddressHit = {
  PROPERTY_ADDRESS?: string;
  address?: string;
  name?: string;
  objectID?: string;
  [key: string]: unknown;
};

// Pennsylvania address autocomplete (replaces Algolia, same as the web's
// getPropertySuggestion). Backend: POST /property-address-suggestion
// {query, hitsPerPage} -> {hits: [{objectID, PROPERTY_ADDRESS}]}.
export const searchAddresses = async (
  query: string,
  hitsPerPage = 5,
): Promise<AddressHit[]> => {
  const q = query.trim();
  if (!q) {
    return [];
  }
  try {
    const res: {hits?: AddressHit[]} = await api.post(
      '/property-address-suggestion',
      {query: q, hitsPerPage},
    );
    return res?.hits ?? [];
  } catch (e) {
    if (__DEV__) {
      console.log('Address suggestion error:', e);
    }
    return [];
  }
};

// Pull the display address out of a hit (same precedence as the web).
export const hitAddress = (h: AddressHit): string =>
  (h.PROPERTY_ADDRESS as string) || h.address || h.name || '';

export interface AddressLookupResult {
  matched_address: string;
  pin_and_parnum: Array<string | number>;
  tax_assessment?: string | number;
  status?: string;
  message?: string;
}

// Resolve a free-text address to pin/parnum/tax via the lookup service.
export const lookupAddress = async (
  address: string,
): Promise<AddressLookupResult | null> => {
  if (!ADDRESS_LOOKUP_API_URL) {
    return null;
  }
  const res = await axios.post(
    ADDRESS_LOOKUP_API_URL,
    {address},
    {timeout: 25000},
  );
  return res.data as AddressLookupResult;
};
