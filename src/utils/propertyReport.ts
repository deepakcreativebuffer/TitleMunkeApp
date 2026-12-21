// PA property report helpers, ported from the web's
// components/common/property-details.jsx so serial numbers and notices match
// what users see on the web.

// Report documents shown in the table. The web keeps `type === 'pdf'`; we also
// accept a `.pdf` name when the type is missing (hides ocr_results_*.txt).
// Order matters: Sr. No. is the 1-based position in this list.
export const isReportPdf = (doc: any): boolean => {
  const type = String(doc?.type ?? '').toLowerCase();
  if (type) {
    return type === 'pdf';
  }
  return String(doc?.name ?? doc?.title ?? '').toLowerCase().endsWith('.pdf');
};

// Web DocTypeRenderer: "Final property report" for the final doc, otherwise
// "Document N".
export const docLabel = (doc: any, index: number): string => {
  const keys = ['name', 'fileName', 'filename', 'document_name', 'title'];
  const isFinal = keys.some(k => {
    const v = doc?.[k];
    return typeof v === 'string' && v.toLowerCase().includes('final');
  });
  return isFinal ? 'Final property report' : `Document ${index + 1}`;
};

// Web getDateRecordedDisplay: date part only, '—' when missing.
export const dateRecordedDisplay = (doc: any): string => {
  const v = doc?.date_of_record;
  if (v === null || v === undefined || v === 'null' || v === '') {
    return '—';
  }
  return typeof v === 'string' ? v.split(' ')[0] : String(v);
};

// Web findSerialNumber: map a notice's document number(s) ("123" or
// "123, 456") to the Sr. No.(s) of the matching `Instrument-<num>.pdf`
// documents, and collect their recorded dates.
export const findSerialNumber = (
  documentNumber: unknown,
  documents: any[],
): {serialNumber: string; recordedDate: string} | null => {
  if (
    typeof documentNumber !== 'string' ||
    !documentNumber.length ||
    !Array.isArray(documents) ||
    !documents.length
  ) {
    return null;
  }
  const docNums = documentNumber
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const dates: string[] = [];
  const serials: number[] = [];
  docNums.forEach(num => {
    const idx = documents.findIndex(
      d => String(d?.name ?? '') === `Instrument-${num}.pdf`,
    );
    if (idx >= 0) {
      serials.push(idx + 1);
      const date = documents[idx]?.date_of_record;
      if (date) {
        dates.push(String(date));
      }
    }
  });
  return {serialNumber: serials.join(','), recordedDate: dates.join(',')};
};

export type Notice = {
  title: string;
  desc: string;
  srNo: string;
  documentName: string;
  action: string;
  recordedDate: string;
};

// propertySummary.review_items → Notices panel rows (same fallbacks as web).
export const buildNotices = (propertySummary: any, pdfDocs: any[]): Notice[] => {
  const items = propertySummary?.review_items;
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item: any) => {
    const parsed = findSerialNumber(item?.document_number, pdfDocs);
    return {
      title: item?.title || '—',
      desc: item?.customer_text || '',
      srNo: parsed?.serialNumber || '—',
      documentName: item?.document_reference || item?.document_number || '—',
      action: item?.action || 'Manual review needed',
      recordedDate: item?.recorded_date || parsed?.recordedDate || '—',
    };
  });
};
