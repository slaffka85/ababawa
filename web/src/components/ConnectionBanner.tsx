import { useEffect, useState } from 'react';
import { subscribeWsStatus } from '../app/realtime';
import type { WsStatus } from '../lib/ws';
import { useT } from '../i18n';
import { IconWifiOff } from './Icons';

export function useWsStatus(): WsStatus {
  const [status, setStatus] = useState<WsStatus>('closed');
  useEffect(() => subscribeWsStatus(setStatus), []);
  return status;
}

/** Баннер «нет соединения, переподключаемся». */
export function ConnectionBanner() {
  const status = useWsStatus();
  const { t } = useT();
  if (status === 'open') return null;

  const text =
    status === 'connecting'
      ? t('connection.connecting')
      : status === 'reconnecting'
        ? t('connection.reconnecting')
        : t('connection.lost');

  return (
    <div className="conn-banner" role="status">
      <IconWifiOff size={16} />
      <span>{text}</span>
    </div>
  );
}

/** Компактный индикатор состояния WS для шапки. */
export function WsIndicator() {
  const status = useWsStatus();
  const { t } = useT();
  const label =
    status === 'open'
      ? t('connection.online')
      : status === 'connecting'
        ? t('connection.connectingShort')
        : status === 'reconnecting'
          ? t('connection.reconnectingShort')
          : t('connection.offline');

  return (
    <span className={`ws-indicator ws-indicator--${status}`} title={label} aria-label={label}>
      <span className="ws-indicator__dot" />
      <span className="ws-indicator__label">{label}</span>
    </span>
  );
}
