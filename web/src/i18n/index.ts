/**
 * Язык интерфейса — первый ru или en из списка браузера.
 * Явный выбор лежит в localStorage (`abv.locale`) и важнее этого списка.
 */
import { useMemo } from 'react';
import { create } from 'zustand';
import { localeFromLanguages } from './detect';
import type { Locale } from './detect';
import { en, ru } from './messages';

export type { Locale };

const catalogs = { ru, en } as const;

export type MessageKey = Leaf<typeof ru>;
export type MessageVars = Record<string, string | number>;

type Leaf<T, P extends string = ''> = T extends string
  ? P
  : { [K in keyof T & string]: Leaf<T[K], P extends '' ? K : `${P}.${K}`> }[keyof T & string];

const STORAGE_KEY = 'abv.locale';

function lookup(locale: Locale, key: string): string {
  const value = key.split('.').reduce<unknown>((node, part) => {
    if (typeof node !== 'object' || node === null) return undefined;
    return (node as Record<string, unknown>)[part];
  }, catalogs[locale]);
  return typeof value === 'string' ? value : key;
}

export function fill(template: string, vars?: MessageVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

export function translate(locale: Locale, key: MessageKey, vars?: MessageVars): string {
  return fill(lookup(locale, key), vars);
}

function readSavedLocale(): Locale | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'ru' || value === 'en' ? value : null;
  } catch {
    return null;
  }
}

function readLanguageTags(): string[] {
  if (typeof navigator === 'undefined') return [];
  const list = navigator.languages;
  if (list && list.length > 0) return [...list];
  return navigator.language ? [navigator.language] : [];
}

/** Сохранённый выбор важнее списка языков браузера. */
export function detectLocale(): Locale {
  const saved = readSavedLocale();
  if (saved) return saved;
  return localeFromLanguages(readLanguageTags());
}

export function applyDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute('content', translate(locale, 'meta.description'));
  const ogLocale = document.querySelector('meta[property="og:locale"]');
  if (ogLocale) ogLocale.setAttribute('content', locale === 'en' ? 'en_US' : 'ru_RU');
}

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

export const useLocaleStore = create<LocaleState>((set) => ({
  locale: detectLocale(),
  setLocale: (locale) => {
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // приватный режим — язык живёт до перезагрузки
    }
    applyDocumentLocale(locale);
    set({ locale });
  },
}));

applyDocumentLocale(useLocaleStore.getState().locale);

export function getLocale(): Locale {
  return useLocaleStore.getState().locale;
}

/** Перевод вне React: тосты, ошибки API, подписи, собранные в сторе. */
export function t(key: MessageKey, vars?: MessageVars): string {
  return translate(getLocale(), key, vars);
}

/** Подписка на язык. Компонент перерисуется, когда человек переключит RU/EN. */
export function useT(): { locale: Locale; t: typeof t } {
  const locale = useLocaleStore((state) => state.locale);
  return useMemo(
    () => ({
      locale,
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale],
  );
}
