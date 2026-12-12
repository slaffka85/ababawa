# SEO (Google и Яндекс)

Публичная витрина Ababawa — это корень сайта `/`. Auth-страницы в поиск не
отдаём. Для них web-nginx возвращает `X-Robots-Tag: noindex, nofollow`, а в
React остаётся дополнительный `meta robots`. Контент для первой волны обхода кладётся в HTML на этапе сборки
(`web/tools/seo-prerender.mjs`), без Playwright.

## Что индексируется

| URL | Индексация |
|---|---|
| `/` | да (prerender + sitemap) |
| `/login`, `/register`, `/forgot-password`, `/verify-email` | нет (`X-Robots-Tag` + `noindex` в рантайме) |

`noindex` и `X-Robots-Tag` **не защищают от перебора паролей**. Это только про
поиск. Защита API — rate limit / блокировки на backend. Auth-маршруты намеренно
не закрываются через `Disallow`: crawler должен увидеть `noindex`, иначе URL
может появиться в выдаче без описания.

## Переменные сборки фронта

Задаются **на билде** web-образа (Docker build-arg / GitHub Actions), не в
`.env.production` на VPS. Локально — в `web/.env` перед `npm run build`.

| Переменная | Обязательна? | Назначение |
|---|---|---|
| `VITE_SITE_URL` | для прода желательно | Публичный origin **без** хвоста `/`, например `https://ababawa.tssv85.com`. Попадает в `canonical`, `og:url`, `og:image`, `sitemap.xml`, `robots.txt`. Если пусто, на билде используется дефолт из `web/Dockerfile` / `seo-prerender.mjs`. |
| `VITE_YANDEX_VERIFICATION` | нет | Код метатега из [Яндекс.Вебмастера](https://webmaster.yandex.ru). Подтверждение владения сайтом. |
| `VITE_GOOGLE_SITE_VERIFICATION` | нет | Код метатега из [Google Search Console](https://search.google.com/search-console). |

`VITE_API_BASE` к SEO не относится (только адрес API).

### GitHub Actions

В workflow деплоя (`/.github/workflows/deploy-vps.yml`) в web-образ уходят
build-args:

- `vars.VITE_SITE_URL` — Repository variable (Settings → Secrets and variables → Actions → Variables). Если не задана, подставляется дефолтный origin.
- `secrets.VITE_YANDEX_VERIFICATION` / `secrets.VITE_GOOGLE_SITE_VERIFICATION` — опциональные Actions secrets.

Настройка в GitHub: `Settings → Secrets and variables → Actions`.

- В `Variables` добавьте `VITE_SITE_URL=https://ababawa.tssv85.com`.
- В `Secrets` добавьте `VITE_GOOGLE_SITE_VERIFICATION` со значением из Google
  Search Console.
- При необходимости добавьте `VITE_YANDEX_VERIFICATION` из Яндекс.Вебмастера.

После push в ветку `monitoring` workflow соберёт web-образ, передаст эти
переменные в Docker build и обновит контейнер на VPS. Файл `.env.production`
на VPS содержит runtime-переменные API, к SEO он не относится.

### Локальная проверка

```powershell
cd web
$env:VITE_SITE_URL = 'https://ababawa.tssv85.com'
npm run build
# смотреть dist/index.html, dist/robots.txt, dist/sitemap.xml
```

## После деплоя

1. В Google Search Console и Яндекс.Вебмастере добавьте сайт.
2. Отправьте sitemap: `https://<домен>/sitemap.xml`.
3. В GSC / Вебмастере проверьте URL `/`: в исходном HTML должны быть H1,
   описание и скриншоты без ожидания JavaScript.
4. При смене домена обновите `VITE_SITE_URL` и пересоберите web-образ.

### Проверка после деплоя

```bash
curl -I https://ababawa.tssv85.com/
curl -I https://ababawa.tssv85.com/login
curl https://ababawa.tssv85.com/robots.txt
curl https://ababawa.tssv85.com/sitemap.xml
```

Для `/` ожидается обычный HTML с индексируемой витриной, для `/login` —
`X-Robots-Tag: noindex, nofollow`. В Search Console после этого отправьте URL
корня на переобход и sitemap.
