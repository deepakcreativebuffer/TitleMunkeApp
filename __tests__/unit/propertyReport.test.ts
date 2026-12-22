import {
  buildNotices,
  dateRecordedDisplay,
  docLabel,
  findSerialNumber,
  isReportPdf,
} from '../../src/utils/propertyReport';

const docs = [
  { name: 'Instrument-100.pdf', type: 'pdf', date_of_record: '2020-01-01' },
  { name: 'Instrument-200.pdf', type: 'pdf', date_of_record: '2021-05-05' },
  { name: 'Final_report.pdf', type: 'pdf' },
];

describe('findSerialNumber', () => {
  it('maps one or more document numbers to Sr. No. and dates', () => {
    expect(findSerialNumber('200', docs)).toEqual({
      serialNumber: '2',
      recordedDate: '2021-05-05',
    });
    expect(findSerialNumber('100, 200', docs)).toEqual({
      serialNumber: '1,2',
      recordedDate: '2020-01-01,2021-05-05',
    });
  });
  it('returns null for bad input and empty strings for no match', () => {
    expect(findSerialNumber(undefined, docs)).toBeNull();
    expect(findSerialNumber('100', [])).toBeNull();
    expect(findSerialNumber('999', docs)).toEqual({ serialNumber: '', recordedDate: '' });
  });
});

describe('buildNotices', () => {
  it('builds rows with the web fallbacks', () => {
    const notices = buildNotices(
      {
        review_items: [
          { title: 'Open mortgage', customer_text: 'Check it', document_number: '100' },
          { document_reference: 'Ref-1', action: 'Call', recorded_date: '2019' },
        ],
      },
      docs,
    );
    expect(notices).toEqual([
      {
        title: 'Open mortgage',
        desc: 'Check it',
        srNo: '1',
        documentName: '100',
        action: 'Manual review needed',
        recordedDate: '2020-01-01',
      },
      {
        title: '—',
        desc: '',
        srNo: '—',
        documentName: 'Ref-1',
        action: 'Call',
        recordedDate: '2019',
      },
    ]);
  });
  it('is empty without review items', () => {
    expect(buildNotices({}, docs)).toEqual([]);
    expect(buildNotices(null, docs)).toEqual([]);
  });
});

describe('document helpers', () => {
  it('isReportPdf', () => {
    expect(isReportPdf({ type: 'pdf' })).toBe(true);
    expect(isReportPdf({ type: 'txt', name: 'a.pdf' })).toBe(false);
    expect(isReportPdf({ name: 'a.PDF' })).toBe(true);
    expect(isReportPdf({ name: 'ocr_results_1.txt' })).toBe(false);
  });
  it('docLabel', () => {
    expect(docLabel({ name: 'Final_report.pdf' }, 0)).toBe('Final property report');
    expect(docLabel({ name: 'x.pdf' }, 2)).toBe('Document 3');
  });
  it('dateRecordedDisplay', () => {
    expect(dateRecordedDisplay({ date_of_record: '2020-01-01 00:00:00' })).toBe('2020-01-01');
    expect(dateRecordedDisplay({ date_of_record: 'null' })).toBe('—');
    expect(dateRecordedDisplay({})).toBe('—');
  });
});
