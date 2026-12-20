import { wsClient } from './ws';
import { useCallStore } from '../store/call';
import { syncPushToken } from './push';

type PresenceStatus = 'online' | 'away';

let localPresence: PresenceStatus = 'online';
let started = false;

function sendPresence(): void {
  if (!wsClient.isOpen()) return;
  try {
    wsClient.send('presence.set', { status: localPresence });
  } catch {
    // Повтор после следующего реконнекта.
  }
}

async function handleCallAction(action: string, callId: string): Promise<void> {
  const store = useCallStore.getState();
  if (store.phase !== 'incoming' || (callId && store.call?.id !== callId)) {
    await store.resyncActiveCall();
  }
  const next = useCallStore.getState();
  if (action === 'accept') await next.acceptIncoming();
  if (action === 'reject') next.rejectIncoming();
}

export function startNativeBridge(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  window.addEventListener('abv-presence', (event) => {
    const status = (event as CustomEvent<string>).detail;
    if (status === 'away' || status === 'online') {
      localPresence = status;
      sendPresence();
    }
  });

  window.addEventListener('abv-call-action', (event) => {
    const detail = (event as CustomEvent<{ action?: string; callId?: string }>).detail;
    if (!detail?.action) return;
    void handleCallAction(detail.action, detail.callId ?? '');
  });

  window.addEventListener('abv-app-resume', () => {
    void syncPushToken();
    sendPresence();
  });

  wsClient.onStatus((status) => {
    if (status === 'open') sendPresence();
  });
}
