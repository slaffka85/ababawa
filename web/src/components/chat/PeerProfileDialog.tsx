import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar';
import { api, humanizeApiError } from '../../lib/api';
import { formatBirthDate, formatListTimestamp } from '../../lib/format';
import type { User, UUID } from '../../lib/types';
import { useChatStore } from '../../store/chat';
import { toast } from '../../store/toast';
import { useT } from '../../i18n';
import { IconClose, IconPhone, IconVideo } from '../Icons';

interface PeerProfileDialogProps {
  userId: UUID | null;
  fallback?: User | null;
  onClose: () => void;
  onCall?: (kind: 'audio' | 'video') => void;
  onMessage?: () => void;
}

/** Чужой профиль: фото, никнейм, подпись и открытые поля. */
export function PeerProfileDialog({
  userId,
  fallback,
  onClose,
  onCall,
  onMessage,
}: PeerProfileDialogProps) {
  const { t } = useT();
  const [user, setUser] = useState<User | null>(fallback ?? null);
  const [loading, setLoading] = useState(false);
  const presence = useChatStore((state) => (userId ? state.presence[userId]?.status : undefined));
  const online = presence === 'online';
  const away = presence === 'away';

  useEffect(() => {
    if (!userId) return;
    setUser(fallback ?? null);
    setLoading(true);
    let cancelled = false;
    void api.users
      .get(userId)
      .then((loaded) => {
        if (!cancelled) setUser(loaded);
      })
      .catch((error) => {
        if (!cancelled) toast.error(t('profile.loadFailed'), humanizeApiError(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, fallback, t]);

  useEffect(() => {
    if (!userId) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [userId, onClose]);

  if (!userId) return null;

  const shown = user ?? fallback;
  const lastSeen = shown?.last_seen_at;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="peer-profile-title">
      <div className="modal__backdrop" onClick={onClose} />
      <div className="modal__panel modal__panel--narrow">
        <header className="modal__head">
          <h2 id="peer-profile-title" className="modal__title">{t('profile.peerTitle')}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            <IconClose size={18} />
          </button>
        </header>
        <div className="modal__body profile">
          {shown ? (
            <>
              <div className="profile__avatar">
                <Avatar id={shown.id} name={shown.nickname} src={shown.avatar_url} size={96} online={online} away={away} />
                <strong className="peer-profile__name">{shown.nickname}</strong>
                <span className="muted">
                  {online
                    ? t('chat.online')
                    : away
                      ? t('chat.away')
                      : lastSeen
                        ? t('chat.lastSeen', { time: formatListTimestamp(lastSeen) })
                        : t('chat.offline')}
                </span>
              </div>
              <dl className="peer-profile">
                <div className="peer-profile__row">
                  <dt>{t('profile.bio')}</dt>
                  <dd>{shown.bio?.trim() ? shown.bio : t('profile.emptyBio')}</dd>
                </div>
                {shown.phone ? (
                  <div className="peer-profile__row">
                    <dt>{t('profile.phone')}</dt>
                    <dd>{shown.phone}</dd>
                  </div>
                ) : null}
                {shown.birth_date ? (
                  <div className="peer-profile__row">
                    <dt>{t('profile.birthDate')}</dt>
                    <dd>{formatBirthDate(shown.birth_date)}</dd>
                  </div>
                ) : null}
                <div className="peer-profile__row">
                  <dt>{t('common.email')}</dt>
                  <dd>{shown.email}</dd>
                </div>
              </dl>
              <div className="peer-profile__actions">
                {onMessage ? (
                  <button type="button" className="btn btn--primary" onClick={onMessage}>
                    {t('profile.writeMessage')}
                  </button>
                ) : null}
                {onCall ? (
                  <>
                    <button type="button" className="btn btn--ghost" onClick={() => onCall('audio')}>
                      <IconPhone size={16} />
                      {t('call.audio')}
                    </button>
                    <button type="button" className="btn btn--ghost" onClick={() => onCall('video')}>
                      <IconVideo size={16} />
                      {t('call.video')}
                    </button>
                  </>
                ) : null}
              </div>
            </>
          ) : (
            <p className="muted">{loading ? t('common.loading') : t('profile.loadFailed')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
