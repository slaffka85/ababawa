/** Постоянная ссылка на APK из GitHub Release `android-latest`. */
export const ANDROID_APK_URL =
  'https://github.com/slaffka85/ababawa/releases/download/android-latest/ababawa.apk';

/**
 * Уже открыто внутри Android WebView-обёртки Ababawa.
 * Новые сборки добавляют токен `AbabawaAndroid`; старые WebView помечаются `; wv)`.
 */
export function isAndroidAppWebView(
  userAgent: string | undefined = typeof navigator === 'undefined' ? undefined : navigator.userAgent,
): boolean {
  const ua = userAgent ?? '';
  if (!ua) return false;
  if (/AbabawaAndroid/i.test(ua)) return true;
  return /Android/i.test(ua) && /;\s*wv\)/i.test(ua);
}
