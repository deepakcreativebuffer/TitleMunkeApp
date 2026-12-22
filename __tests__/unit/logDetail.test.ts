import {formatLogDetail} from '../../src/utils';

describe('formatLogDetail', () => {
  it('shows a PA report download as its address and parcel', () => {
    const raw = JSON.stringify({
      zipUrl:
        'https://title-search-storage.s3.amazonaws.com/scraped_data/bb2e91ae/ADDRESS_2868-reading-rd_PIN_548693397813_PARNUM_1_documents.zip',
    });
    expect(formatLogDetail(raw)).toBe(
      'Downloaded report: 2868 READING RD (Parcel 548693397813)',
    );
  });

  it('falls back to the file name for other links', () => {
    const raw = JSON.stringify({
      zipUrl: 'https://x.s3.amazonaws.com/a/My%20Report.pdf?X-Amz-Signature=1',
    });
    expect(formatLogDetail(raw)).toBe('Downloaded report: My Report');
  });

  it('leaves other details as before', () => {
    expect(formatLogDetail('{"detail":"User logged in"}')).toBe('User logged in');
    expect(formatLogDetail('{"address":"1 Main St, PA"}')).toBe('1 Main St, PA');
    expect(formatLogDetail('Organisation created')).toBe('organization created');
  });
});
