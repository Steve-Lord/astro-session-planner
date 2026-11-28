import { describe, expect, it } from 'vitest';
import { SKY_ENDPOINT } from '../../src/lib/sky/skyImage';
import { skyImageCaching } from '../../src/lib/sky/skyImageCache';

describe('skyImageCaching', () => {
  it('matches only hips2fits and caches only 200', () => {
    const match = (u: string) => skyImageCaching.urlPattern({ url: new URL(u) });
    expect(match(`${SKY_ENDPOINT}?ra=1&dec=2`)).toBe(true);
    expect(match('https://api.open-meteo.com/v1/forecast')).toBe(false);
    expect(match('https://alasky.cds.unistra.fr/other')).toBe(false);
    expect(skyImageCaching.handler).toBe('CacheFirst');
    expect(skyImageCaching.options.cacheName).toBe('sky-images');
    expect(skyImageCaching.options.expiration.maxEntries).toBe(300);
    expect(skyImageCaching.options.expiration).toEqual({ maxEntries: 300, purgeOnQuotaError: true });
    expect(skyImageCaching.options.cacheableResponse).toEqual({ statuses: [200], headers: { 'content-type': 'image/jpeg' } });
  });
});
