import {uploadPath} from '../../src/services/attachmentUpload';

describe('uploadPath', () => {
  it('keeps Android content:// URIs untouched (encoded ids must stay encoded)', () => {
    const uri =
      'content://com.android.providers.downloads.documents/document/raw%3A%2Fstorage%2Femulated%2F0%2FDownload%2Fa.pdf';
    expect(uploadPath(uri)).toBe(uri);
  });

  it('strips file:// and decodes iOS paths', () => {
    expect(uploadPath('file:///var/mobile/tmp/My%20File.pdf')).toBe(
      '/var/mobile/tmp/My File.pdf',
    );
  });

  it('returns the bare path when it is not valid percent-encoding', () => {
    expect(uploadPath('file:///tmp/100%.txt')).toBe('/tmp/100%.txt');
  });
});
