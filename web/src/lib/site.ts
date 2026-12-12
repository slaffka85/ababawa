/** Публичный origin сайта (для canonical / Open Graph / sitemap). */
export function getSiteUrl(): string {
  const raw = (import.meta.env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '');
  return raw;
}

export function absoluteUrl(path: string): string {
  const site = getSiteUrl();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return site ? `${site}${normalized}` : normalized;
}
