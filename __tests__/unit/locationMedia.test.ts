import { coordsFrom, staticMapUrl } from '../../src/components/LocationMedia';

describe('coordsFrom', () => {
  it('parses numbers and numeric strings', () => {
    expect(coordsFrom(40.1, -75.2)).toEqual({ latitude: 40.1, longitude: -75.2 });
    expect(coordsFrom('40.1', '-75.2')).toEqual({ latitude: 40.1, longitude: -75.2 });
  });
  it('rejects missing, invalid and 0,0', () => {
    expect(coordsFrom(null, 1)).toBeNull();
    expect(coordsFrom(1, undefined)).toBeNull();
    expect(coordsFrom('', '')).toBeNull();
    expect(coordsFrom('abc', 1)).toBeNull();
    expect(coordsFrom(0, 0)).toBeNull();
  });
});

describe('staticMapUrl', () => {
  it('centres and marks the point', () => {
    const url = staticMapUrl({ latitude: 1.5, longitude: 2.5 });
    expect(url).toContain('center=1.5,2.5');
    expect(url).toContain('markers=color:red%7C1.5,2.5');
  });
});
