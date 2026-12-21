import {
  generateNycReport,
  getNycPropertyDetails,
  getNycSearchedStatus,
  seedNycChatbotIndex,
} from '../api/nyc.api';
import { getIndexMetadata } from './roleDetails';
import { fetchReportDocument } from './reportFiles';
import { previewLocalFile, saveLocalFile } from '../utils/documents';
import type { NycLotParam } from '../types';

// NYC report flow, same calls as the web's AdvancedPropertyDetails:
//   POST /report/generate-nyc-report-and-charge {boro, block, lot,
//        isGenratedfromDoc, isRegenrating?} → {searchId} (async) | {url} (ready)
//   GET  /search-history-by-search-id?searchId → {status, zip_url|download_link}
//   when done: reload /api/property/single_details and POST it to the NY
//   chatbot index (only after a report, never on a plain page load).

export type GenerateResult =
  | { kind: 'started'; searchId: string }
  | { kind: 'ready'; url: string };

export const startNycReport = async (
  lot: NycLotParam,
  opts?: { regenerating?: boolean },
): Promise<GenerateResult> => {
  const res: any = await generateNycReport({
    boro: lot.boro,
    block: lot.block,
    lot: lot.lot,
    isGenratedfromDoc: !!lot.fromDoc,
    ...(opts?.regenerating ? { isRegenrating: true } : {}),
  });
  const searchId = res?.data?.searchId || res?.searchId;
  const url = res?.data?.url || res?.url;
  if (searchId) {
    return { kind: 'started', searchId: String(searchId) };
  }
  if (url) {
    return { kind: 'ready', url: String(url) };
  }
  throw new Error(res?.msg || res?.message || 'Failed to generate report');
};

export type NycReportStatus = {
  status: string;
  downloadLink?: string;
};

export const checkNycReport = async (
  searchId: string,
): Promise<NycReportStatus> => {
  const res: any = await getNycSearchedStatus(searchId);
  const body = res?.data ?? res ?? {};
  return {
    status: String(body.status ?? 'IN_PROGRESS'),
    downloadLink: body.zip_url || body.download_link || undefined,
  };
};

// Reload the finished property and feed it to the NY chatbot index.
// Returns the fresh details (or null). Index failures are swallowed, like
// the web.
export const reloadAndSeedChatbot = async (
  lot: Pick<NycLotParam, 'boro' | 'block' | 'lot' | 'fromDoc'>,
): Promise<any | null> => {
  try {
    const res: any = await getNycPropertyDetails({
      boro: lot.boro,
      block: lot.block,
      lot: lot.lot,
      isGenratedfromDoc: !!lot.fromDoc,
    });
    const data = res?.data || res || {};
    if (!data || Object.keys(data).length === 0) {
      return null;
    }
    try {
      await seedNycChatbotIndex({
        user_metadata: res?.user_metadata || (await getIndexMetadata()),
        data,
      });
    } catch {
      /* chatbot index is best-effort */
    }
    return data;
  } catch {
    return null;
  }
};

// Open the final report (signed URL → local file). PDFs open in the viewer;
// anything else (ZIP) goes to the save/share sheet.
export const openNycReport = async (rawUrl: string, name: string) => {
  const file = await fetchReportDocument(rawUrl, name);
  if (file.ext === 'pdf') {
    previewLocalFile(file);
  } else {
    await saveLocalFile(file);
  }
};
