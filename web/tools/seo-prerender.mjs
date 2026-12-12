/**
 * После vite build кладёт в dist HTML с текстом и картинками витрины.
 * Google и особенно Yandex получают контент в первой волне, без ожидания JS.
 *
 * Индексируется только `/`. Auth-страницы в robots.txt закрыты (Disallow)
 * и в рантайме получают meta robots=noindex.
 *
 * Запуск: node tools/seo-prerender.mjs
 * Origin: VITE_SITE_URL или SITE_URL (без хвоста /).
 * Подробнее: docs/SEO.md
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const SITE = (
  process.env.VITE_SITE_URL ||
  process.env.SITE_URL ||
  'https://ababawa.tssv85.com'
)
  .trim()
  .replace(/\/+$/, '');

const OG_IMAGE = `${SITE}/screenshots/chat.png`;

const COPY = {
  title: 'Ababawa — чаты и видеозвонки',
  description: 'Личные чаты, голосовые и видеозвонки. Рядом с тобой. Давай поболтаем',
  slogan: 'Рядом с тобой. Давай поболтаем',
  lead: 'Личные чаты, голосовые и видеозвонки. Рядом с тобой. Давай поболтаем',
  signIn: 'Войти',
  register: 'Зарегистрироваться',
  chatTitle: 'Семья',
  chatText: 'Мама и Миша пишут с одной стороны, папа отвечает со своей.',
  chatAlt: 'Семейный чат Ababawa: слева сообщения мамы и сына с фотографиями, справа ответы папы',
  callTitle: 'Звонок',
  callText: 'На видео мама с двухлетним сыном, с другой стороны папа.',
  callAlt: 'Видеозвонок Ababawa: на видео мама с двухлетним сыном, в окошке папа',
  note: 'Чат снят в приложении. На звонке фото стоят на месте видео.',
  ogImageAlt: 'Скриншот семейного чата Ababawa',
};

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function upsertMeta(html, attr, key, content) {
  const re = new RegExp(`<meta\\s+${attr}="${key}"[^>]*>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
  if (re.test(html)) return html.replace(re, tag);
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function upsertLink(html, rel, href) {
  const re = new RegExp(`<link\\s+rel="${rel}"[^>]*>`, 'i');
  const tag = `<link rel="${rel}" href="${escapeHtml(href)}" />`;
  if (re.test(html)) return html.replace(re, tag);
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function setTitle(html, title) {
  return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
}

function showcaseHtml() {
  return `
    <section class="auth__showcase" aria-labelledby="seo-showcase-title">
      <p class="auth__showcase-kicker">Ababawa</p>
      <h2 class="auth__showcase-title" id="seo-showcase-title">${escapeHtml(COPY.slogan)}</h2>
      <div class="auth__shots">
        <figure class="auth__shot">
          <img
            class="auth__shot-image"
            src="/screenshots/chat.png"
            alt="${escapeHtml(COPY.chatAlt)}"
            width="960"
            height="680"
          />
          <figcaption class="auth__shot-caption">
            <h3>${escapeHtml(COPY.chatTitle)}</h3>
            <p>${escapeHtml(COPY.chatText)}</p>
          </figcaption>
        </figure>
        <figure class="auth__shot">
          <img
            class="auth__shot-image"
            src="/screenshots/call.png"
            alt="${escapeHtml(COPY.callAlt)}"
            width="960"
            height="680"
          />
          <figcaption class="auth__shot-caption">
            <h3>${escapeHtml(COPY.callTitle)}</h3>
            <p>${escapeHtml(COPY.callText)}</p>
          </figcaption>
        </figure>
      </div>
      <p class="auth__note">${escapeHtml(COPY.note)}</p>
    </section>`;
}

function homeBody() {
  return `
    <main class="auth seo-prerender">
      <div class="auth__layout">
        <div class="auth__card">
          <div class="auth__brand">
            <h1 class="auth__title">Ababawa</h1>
            <p class="auth__slogan">${escapeHtml(COPY.slogan)}</p>
          </div>
          <p class="auth__subtitle">${escapeHtml(COPY.lead)}</p>
          <p><a href="/login">${escapeHtml(COPY.signIn)}</a>
            · <a href="/register">${escapeHtml(COPY.register)}</a></p>
        </div>
        ${showcaseHtml()}
      </div>
    </main>`;
}

function jsonLd() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Ababawa',
    url: SITE,
    applicationCategory: 'CommunicationApplication',
    operatingSystem: 'Web',
    description: COPY.description,
    image: OG_IMAGE,
    inLanguage: ['ru', 'en'],
  };
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

function applyHead(html, { title, description, path }) {
  let next = setTitle(html, title);
  next = upsertMeta(next, 'name', 'description', description);
  next = upsertMeta(next, 'name', 'robots', 'index, follow');
  next = upsertMeta(next, 'property', 'og:type', 'website');
  next = upsertMeta(next, 'property', 'og:site_name', 'Ababawa');
  next = upsertMeta(next, 'property', 'og:title', title);
  next = upsertMeta(next, 'property', 'og:description', description);
  next = upsertMeta(next, 'property', 'og:url', `${SITE}${path === '/' ? '/' : path}`);
  next = upsertMeta(next, 'property', 'og:image', OG_IMAGE);
  next = upsertMeta(next, 'property', 'og:image:alt', COPY.ogImageAlt);
  next = upsertMeta(next, 'property', 'og:locale', 'ru_RU');
  next = upsertMeta(next, 'property', 'og:locale:alternate', 'en_US');
  next = upsertMeta(next, 'name', 'twitter:card', 'summary_large_image');
  next = upsertMeta(next, 'name', 'twitter:title', title);
  next = upsertMeta(next, 'name', 'twitter:description', description);
  next = upsertMeta(next, 'name', 'twitter:image', OG_IMAGE);
  next = upsertLink(next, 'canonical', `${SITE}${path === '/' ? '/' : path}`);

  const yandex = (process.env.VITE_YANDEX_VERIFICATION || '').trim();
  const google = (process.env.VITE_GOOGLE_SITE_VERIFICATION || '').trim();
  if (yandex) next = upsertMeta(next, 'name', 'yandex-verification', yandex);
  if (google) next = upsertMeta(next, 'name', 'google-site-verification', google);

  if (!next.includes('application/ld+json')) {
    next = next.replace(/<\/head>/i, `    ${jsonLd()}\n  </head>`);
  }
  return next;
}

function injectRoot(html, body) {
  return html.replace(
    /<div id="root"><\/div>/i,
    `<div id="root">${body}\n    </div>`,
  );
}

async function writeRoute(shell, route) {
  const html = injectRoot(applyHead(shell, route), route.body);
  const out = join(DIST, route.file);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, html, 'utf8');
  console.log(`[seo-prerender] ${route.path} → ${route.file}`);
}

async function writeRobots() {
  const body = `User-agent: *
Allow: /
Clean-param: v /screenshots/

Sitemap: ${SITE}/sitemap.xml
`;
  await writeFile(join(DIST, 'robots.txt'), body, 'utf8');
  console.log('[seo-prerender] robots.txt');
}

async function writeSitemap() {
  const today = new Date().toISOString().slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
  await writeFile(join(DIST, 'sitemap.xml'), xml, 'utf8');
  console.log('[seo-prerender] sitemap.xml');
}

const shell = await readFile(join(DIST, 'index.html'), 'utf8');

await writeRoute(shell, {
  path: '/',
  file: 'index.html',
  title: COPY.title,
  description: COPY.description,
  body: homeBody(),
});

await writeRobots();
await writeSitemap();

console.log(`[seo-prerender] site=${SITE}`);
