import { absoluteUrl, getSiteUrl } from './site';

export interface SeoInput {
  title: string;
  description: string;
  path: string;
  imagePath?: string;
  imageAlt?: string;
  noindex?: boolean;
}

function ensureMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let node = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!node) {
    node = document.createElement('meta');
    node.setAttribute(attr, key);
    document.head.appendChild(node);
  }
  node.setAttribute('content', content);
}

function ensureLink(rel: string, href: string): void {
  if (typeof document === 'undefined') return;
  let node = document.head.querySelector(`link[rel="${rel}"]`);
  if (!node) {
    node = document.createElement('link');
    node.setAttribute('rel', rel);
    document.head.appendChild(node);
  }
  node.setAttribute('href', href);
}

/** Служебные auth-страницы: не индексировать (дополнение к Disallow в robots.txt). */
export function applyNoIndex(): void {
  if (typeof document === 'undefined') return;
  ensureMeta('name', 'robots', 'noindex, nofollow');
}

/** Title, description, Open Graph и canonical — для Google, Yandex и превью. */
export function applySeo({
  title,
  description,
  path,
  imagePath = '/screenshots/chat.png',
  imageAlt,
  noindex = false,
}: SeoInput): void {
  if (typeof document === 'undefined') return;

  document.title = title;
  ensureMeta('name', 'description', description);
  ensureMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');

  const url = absoluteUrl(path);
  const image = absoluteUrl(imagePath);
  const site = getSiteUrl();

  ensureMeta('property', 'og:type', 'website');
  ensureMeta('property', 'og:site_name', 'Ababawa');
  ensureMeta('property', 'og:title', title);
  ensureMeta('property', 'og:description', description);
  ensureMeta('property', 'og:url', url);
  ensureMeta('property', 'og:image', image);
  if (imageAlt) ensureMeta('property', 'og:image:alt', imageAlt);
  ensureMeta('property', 'og:locale', document.documentElement.lang === 'en' ? 'en_US' : 'ru_RU');
  ensureMeta('property', 'og:locale:alternate', document.documentElement.lang === 'en' ? 'ru_RU' : 'en_US');

  ensureMeta('name', 'twitter:card', 'summary_large_image');
  ensureMeta('name', 'twitter:title', title);
  ensureMeta('name', 'twitter:description', description);
  ensureMeta('name', 'twitter:image', image);

  if (site) ensureLink('canonical', url);
}
