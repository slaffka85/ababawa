/** Жизненный цикл сессии: восстановление, запуск realtime, выход, потеря сессии. */
import { onAuthFailure } from '../lib/api';
import { wsClient } from '../lib/ws';
import { useAuthStore } from '../store/auth';
import { useCallStore } from '../store/call';
import { useChatStore } from '../store/chat';
import { toast } from '../store/toast';
import { t } from '../i18n';
import { startRealtime, stopRealtime } from './realtime';

/** Загружаем пользователя. Поднятие realtime делает App по появлению user. */
export async function bootstrapApp(): Promise<void> {
  await useAuthStore.getState().bootstrap();
}

function resumeRealtime(): void {
  if (!useAuthStore.getState().user) return;
  void wsClient.connect();
}

function onAppVisible(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  resumeRealtime();
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', onAppVisible);
  window.addEventListener('pageshow', onAppVisible);
  window.addEventListener('abv-app-resume', onAppVisible);
}

export function startSession(userId: string): void {
  const chat = useChatStore.getState();
  chat.setMyUserId(userId);
  startRealtime();
  void wsClient.connect();
  void chat.loadConversations();
  // Активный звонок мог продолжаться, пока приложение было закрыто.
  void useCallStore.getState().resyncActiveCall();
}

export function stopSession(): void {
  stopRealtime();
  useChatStore.getState().reset();
  useCallStore.getState().reset();
}

/** Выход по кнопке. */
export async function logoutSession(): Promise<void> {
  await useAuthStore.getState().logout();
  stopSession();
}

/**
 * Сессию восстановить нельзя (refresh отозван/просрочен).
 * Уходим на /login: корень теперь витрина для гостей, а не редирект.
 */
export function handleAuthFailure(): void {
  stopSession();
  useAuthStore.getState().forceSignOut(t('session.expiredReason'));
  toast.error(t('session.expiredTitle'), t('session.expiredHint'));
  const path = window.location.pathname;
  if (path === '/' || path === '') {
    window.location.replace('/login');
  }
}

/** Единая точка регистрации обработчика из api.ts. */
export function registerAuthFailureHandler(): () => void {
  return onAuthFailure(handleAuthFailure);
}
