import { useEffect } from 'react';
import { Avatar } from '../Avatar';
import { callKindLabel } from '../../lib/format';
import { ringtone } from '../../lib/ringtone';
import { useCallStore } from '../../store/call';
import { useT } from '../../i18n';
import { IconPhone, IconPhoneOff, IconVideo } from '../Icons';

/** Входящий звонок: имя, тип, принять/отклонить. */
export function IncomingCallModal() {
  const phase = useCallStore((state) => state.phase);
  const call = useCallStore((state) => state.call);
  const acceptIncoming = useCallStore((state) => state.acceptIncoming);
  const rejectIncoming = useCallStore((state) => state.rejectIncoming);
  const { t } = useT();

  // Страховка: если модалку убрали другим путём — рингтон не должен остаться играть.
  useEffect(() => () => ringtone.stop(), []);

  if (phase !== 'incoming' || !call) return null;

  const peer = call.peer;
  const isVideo = call.kind === 'video';

  return (
    <div className="call-modal" role="dialog" aria-modal="true" aria-label={t('call.incoming')}>
      <div className="call-modal__card">
        <p className="call-modal__kind">
          {isVideo ? <IconVideo size={16} /> : <IconPhone size={16} />}
          {callKindLabel(call.kind)}
        </p>

        <Avatar id={peer?.id ?? call.id} name={peer?.nickname ?? t('common.peer')} src={peer?.avatar_url} size={92} />
        <h2 className="call-modal__name">{peer?.nickname ?? t('common.peer')}</h2>
        <p className="call-modal__hint">{t('call.incoming')}</p>

        <div className="call-modal__actions">
          <button type="button" className="call-btn call-btn--reject" onClick={rejectIncoming}>
            <IconPhoneOff size={24} />
            <span>{t('call.decline')}</span>
          </button>
          <button type="button" className="call-btn call-btn--accept" onClick={() => void acceptIncoming()}>
            <IconPhone size={24} />
            <span>{t('call.accept')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
