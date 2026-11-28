/** Workbox runtime caching for sky images: cached on first load so a viewed field works offline. */
export const skyImageCaching = {
  urlPattern: ({ url }: { url: URL }): boolean =>
    url.origin === 'https://alasky.cds.unistra.fr' && url.pathname.startsWith('/hips-image-services/hips2fits'),
  handler: 'CacheFirst' as const,
  options: {
    cacheName: 'sky-images',
    expiration: { maxEntries: 300, purgeOnQuotaError: true },
    // The content-type header keeps a 200 non-image from ever sticking in the cache.
    cacheableResponse: { statuses: [200], headers: { 'content-type': 'image/jpeg' } },
  },
};
