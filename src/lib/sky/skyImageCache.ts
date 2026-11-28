/** Workbox runtime caching for sky images: cached on first load so a viewed field works offline. */
export const skyImageCaching = {
  urlPattern: ({ url }: { url: URL }): boolean =>
    url.origin === 'https://alasky.cds.unistra.fr' && url.pathname.startsWith('/hips-image-services/hips2fits'),
  handler: 'CacheFirst' as const,
  options: {
    cacheName: 'sky-images',
    expiration: { maxEntries: 300 },
    cacheableResponse: { statuses: [200] },
  },
};
