import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANDROID_APK_URL, isAndroidAppWebView } from '../src/lib/android-app.ts';

test('stable APK download URL points at android-latest/ababawa.apk', () => {
  assert.equal(
    ANDROID_APK_URL,
    'https://github.com/slaffka85/ababawa/releases/download/android-latest/ababawa.apk',
  );
});

test('detects the Ababawa Android WebView wrapper', () => {
  assert.equal(
    isAndroidAppWebView(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 AbabawaAndroid',
    ),
    true,
  );
  assert.equal(
    isAndroidAppWebView(
      'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.43 Mobile Safari/537.36',
    ),
    true,
  );
});

test('does not treat mobile Chrome or desktop browsers as the wrapper', () => {
  assert.equal(
    isAndroidAppWebView(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
    ),
    false,
  );
  assert.equal(
    isAndroidAppWebView(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    ),
    false,
  );
  assert.equal(isAndroidAppWebView(''), false);
});
