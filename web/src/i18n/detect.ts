export type Locale = 'ru' | 'en';

/**
 * Первый ru или en в списке языков человека.
 * Пустой список (нет navigator) остаётся ru.
 * Если языки есть, но среди них нет ru и en — en.
 * Та же развилка стоит в index.html, чтобы lang был верным до загрузки модулей.
 */
export function localeFromLanguages(languages: readonly string[]): Locale {
  let sawTag = false;
  for (const tag of languages) {
    const base = tag.trim().toLowerCase().split('-')[0];
    if (!base) continue;
    sawTag = true;
    if (base === 'ru' || base === 'en') return base;
  }
  return sawTag ? 'en' : 'ru';
}
