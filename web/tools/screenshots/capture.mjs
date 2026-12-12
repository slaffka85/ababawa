#!/usr/bin/env node
/**
 * Снимает два скриншота реального приложения для страницы входа:
 * `chat.png` (семейный чат) и `call.png` (звонок папы маме).
 *
 * Требования:
 *  - запущены API (:8082) и Vite (`npm run local`, :5174);
 *  - БД наполнена `seed-demo.mjs`;
 *  - установлен Chrome или Edge (Playwright запускает системный браузер,
 *    поэтому `npx playwright install` не нужен).
 *
 * Запуск из каталога `web`:
 *   node tools/screenshots/capture.mjs
 *
 * Звонок настоящий: два браузера соединяются через WebSocket-сигналинг и WebRTC
 * с фейковыми медиаустройствами Chrome.
 */

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const BASE = process.env.ABV_DEMO_WEB ?? 'http://localhost:5174';
const PASSWORD = 'password123';
const PAPA = 'sergey.orlov@mail.ru';
const MAMA = 'olga.orlov@mail.ru';
const MISHA = 'misha.orlov@mail.ru';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'screenshots');
const DESKTOP = { width: 960, height: 680 };

const LAUNCH_ARGS = [
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  '--autoplay-policy=no-user-gesture-required',
  '--disable-features=Translate,MediaRouter',
];

async function launch() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ channel, headless: true, args: LAUNCH_ARGS });
    } catch (error) {
      console.warn(`не удалось запустить ${channel}: ${error.message.split('\n')[0]}`);
    }
  }
  throw new Error('нужен установленный Chrome или Edge');
}

async function login(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector('.conv', { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
}

async function openConversation(page, title) {
  await page.locator('.conv', { hasText: title }).first().click();
  await page.waitForSelector('.thread .msg', { timeout: 15_000 });
  // Даём автопрокрутке и presence-событиям устояться.
  await page.waitForTimeout(700);
}

async function waitForPhotos(page) {
  await page.waitForFunction(
    () => {
      const images = [...document.querySelectorAll('.avatar__photo, .avatar-stack__face')];
      return images.length > 0 && images.every((img) => img.complete && img.naturalWidth > 0);
    },
    undefined,
    { timeout: 15_000 },
  );
}

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await waitForPhotos(page);
  await page.screenshot({ path: join(OUT, name), animations: 'disabled' });
  console.log(`✓ ${name}`);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  const origin = new URL(BASE).origin;

  const mamaContext = await browser.newContext({
    viewport: DESKTOP,
    locale: 'ru-RU',
    permissions: ['microphone', 'camera'],
  });
  const mishaContext = await browser.newContext({
    viewport: DESKTOP,
    locale: 'ru-RU',
    permissions: ['microphone', 'camera'],
  });
  const papaContext = await browser.newContext({
    viewport: DESKTOP,
    locale: 'ru-RU',
    permissions: ['microphone', 'camera'],
  });
  await mamaContext.grantPermissions(['microphone', 'camera'], { origin });
  await mishaContext.grantPermissions(['microphone', 'camera'], { origin });
  await papaContext.grantPermissions(['microphone', 'camera'], { origin });

  // Мама и Миша в сети, чтобы в списке папы горели зелёные точки.
  const mamaPage = await mamaContext.newPage();
  mamaPage.on('pageerror', (error) => console.warn('mama pageerror:', error.message));
  await login(mamaPage, MAMA);

  const mishaPage = await mishaContext.newPage();
  mishaPage.on('pageerror', (error) => console.warn('misha pageerror:', error.message));
  await login(mishaPage, MISHA);

  const papaPage = await papaContext.newPage();
  papaPage.on('pageerror', (error) => console.warn('papa pageerror:', error.message));
  await login(papaPage, PAPA);

  // 1. Семейный чат глазами папы: мама и сын слева, его ответы справа.
  await openConversation(papaPage, 'Семья');
  await shot(papaPage, 'chat.png');

  // 2. Настоящий звонок: папа звонит маме, на экране — её фото.
  await openConversation(papaPage, 'Мама');
  await papaPage.click('.chat-head button[aria-label="Аудиозвонок"]');
  await mamaPage.waitForSelector('.call-modal', { timeout: 15_000 });
  await mamaPage.click('.call-btn--accept');
  await papaPage.waitForFunction(
    () => document.querySelector('.call-overlay__state')?.textContent?.includes('Соединение установлено'),
    undefined,
    { timeout: 25_000 },
  );
  // Фейковые медиаустройства Chrome поднимают жёлтую подсказку «не слышно».
  // На витрине она выглядит как поломка, хотя звонок установлен.
  await papaPage.addStyleTag({ content: '.call-overlay__hint { display: none !important; }' });
  await papaPage.waitForTimeout(2200);
  await shot(papaPage, 'call.png');

  await papaPage.click('.call-btn--hangup');
  await browser.close();
  console.log(`Готово: ${OUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
