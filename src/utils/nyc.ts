import type { NycLotParam } from '../types';
import { boroughName } from '../api/nyc.api';

// Shared NYC helpers (ported from the web's ny-search / AdvanceSearchRecord /
// NySearchHistoryTable / PropertyMergerModal row logic).

const NAME_TO_CODE: Record<string, string> = {
  manhattan: '1',
  bronx: '2',
  brooklyn: '3',
  queens: '4',
  'staten island': '5',
  mn: '1',
  bx: '2',
  bk: '3',
  qn: '4',
  si: '5',
};

// "Brooklyn" / "BK" / 3 → "3" (web getBoroughCode).
export const boroCode = (b?: unknown): string => {
  if (b === null || b === undefined || b === '') {
    return '';
  }
  const s = String(b).trim();
  return NAME_TO_CODE[s.toLowerCase()] ?? s;
};

// 10-digit BBL without the ".0" the datasets sometimes carry.
export const bblString = (row: any): string => {
  if (row?.bbl) {
    return String(row.bbl).split('.')[0];
  }
  const code = boroCode(row?.borough ?? row?.boro ?? row?.borocode);
  if (code && row?.block && row?.lot) {
    return `${code}${String(row.block).padStart(5, '0')}${String(
      row.lot,
    ).padStart(4, '0')}`;
  }
  return '';
};

// Parse "1017220033" → borough/block/lot (web parseBbl).
export const parseBbl = (bbl?: unknown) => {
  const clean = String(bbl ?? '')
    .split('.')[0]
    .trim()
    .padStart(10, '0');
  return {
    boro: clean.charAt(0),
    block: String(parseInt(clean.substring(1, 6), 10) || ''),
    lot: String(parseInt(clean.substring(6, 10), 10) || ''),
  };
};

// A list row → the NycProperty route params (web builds the same from
// row.borough/boro/borocode + block + lot, falling back to the BBL).
export const lotFromRow = (
  row: any,
  opts?: { fromDoc?: boolean },
): NycLotParam | null => {
  let boro = boroCode(row?.borocode ?? row?.boro ?? row?.borough);
  let block = row?.block != null ? String(row.block) : '';
  let lot = row?.lot != null ? String(row.lot) : '';
  if ((!boro || !block || !lot) && row?.bbl) {
    const p = parseBbl(row.bbl);
    boro = boro || p.boro;
    block = block || p.block;
    lot = lot || p.lot;
  }
  if (!boro || !block || !lot) {
    return null;
  }
  return {
    boro,
    block,
    lot,
    bbl: bblString(row) || undefined,
    address: rowAddress(row),
    ...(opts?.fromDoc ? { fromDoc: true } : {}),
    property: row,
  };
};

export const rowAddress = (row: any): string =>
  row?.address || row?.property_address || row?.street_name || 'N/A';

export const rowBorough = (row: any): string =>
  boroughName(row?.borough ?? row?.boro ?? row?.borocode);

// Same identity the web uses for its per-lot localStorage key
// (`nyc_report_search_${boro}_${block}_${lot}`).
export const lotKey = (l: { boro?: unknown; block?: unknown; lot?: unknown }) =>
  `${boroCode(l.boro)}_${l.block ?? ''}_${l.lot ?? ''}`;

export const isPendingStatus = (s?: string | null) =>
  s === 'IN_PROGRESS' || s === 'PENDING' || s === 'PROCESSING';

export const rowLatLng = (
  row: any,
): { latitude: number; longitude: number } | null => {
  const lat = parseFloat(row?.latitude ?? row?.lat ?? row?.pluto?.latitude);
  const lng = parseFloat(
    row?.longitude ?? row?.long ?? row?.lng ?? row?.pluto?.longitude,
  );
  return isFinite(lat) &&
    isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
    ? { latitude: lat, longitude: lng }
    : null;
};

// ACRIS public document page (web "Open" link).
export const acrisDocumentUrl = (docId: string) =>
  `https://a836-acris.nyc.gov/DS/DocumentSearch/DocumentDetail?doc_id=${encodeURIComponent(
    docId,
  )}`;
