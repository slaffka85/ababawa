/** Сохранение языка интерфейса в аккаунте. Гость по-прежнему пишет только в браузер. */
import { t, useLocaleStore } from '../i18n';
import type { Locale } from '../i18n';
import { api } from './api';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

/**
 * Переключает интерфейс сразу и, если человек вошёл, записывает язык в профиль.
 * Ошибка запроса возвращает прежний язык.
 */
export async function chooseAccountLocale(locale: Locale): Promise<void> {
  const previous = useLocaleStore.getState().locale;
  const user = useAuthStore.getState().user;
  if (previous === locale && user?.lang === locale) return;
  useLocaleStore.getState().setLocale(locale);
  if (!user || user.lang === locale) return;
  try {
    const { user: updated } = await api.auth.patchMe({ lang: locale });
    useAuthStore.getState().setUser(updated);
  } catch {
    useLocaleStore.getState().setLocale(previous);
    toast.error(t('settings.languageFailed'));
  }
}
