/**
 * Каталоги ru и en обязаны совпадать по ключам и подстановкам {name}.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localeFromLanguages } from '../src/i18n/detect.ts';
import { en, ru } from '../src/i18n/messages.ts';

function leaves(value: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === 'string') {
    out.set(prefix, value);
    return out;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      for (const [childPath, childValue] of leaves(child, path)) out.set(childPath, childValue);
    }
  }
  return out;
}

function tokens(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort();
}

test('ru and en catalogs share keys, placeholders, and non-empty text', () => {
  const russian = leaves(ru);
  const english = leaves(en);
  assert.deepEqual([...english.keys()].sort(), [...russian.keys()].sort());
  for (const [key, value] of russian) {
    assert.ok(value.trim().length > 0, `empty ru: ${key}`);
    const translated = english.get(key);
    assert.ok(translated && translated.trim().length > 0, `empty en: ${key}`);
    assert.deepEqual(tokens(translated ?? ''), tokens(value), key);
  }
});

test('locale follows the first supported language in the user list', () => {
  assert.equal(localeFromLanguages(['ru-RU', 'en-US']), 'ru');
  assert.equal(localeFromLanguages(['en-GB']), 'en');
  assert.equal(localeFromLanguages(['de-DE', 'en-US']), 'en');
  assert.equal(localeFromLanguages(['de-DE', 'ru-RU']), 'ru');
  assert.equal(localeFromLanguages(['fr-FR']), 'en');
  assert.equal(localeFromLanguages([]), 'ru');
});
