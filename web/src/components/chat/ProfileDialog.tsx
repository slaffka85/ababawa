import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Avatar } from '../Avatar';
import { api, humanizeApiError, MAX_FILE_BYTES } from '../../lib/api';
import { useAuthStore } from '../../store/auth';
import { toast } from '../../store/toast';
import { useT } from '../../i18n';
import { IconClose } from '../Icons';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

interface ProfileDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Свой профиль: никнейм и фото. Фото уходит на сервер, не внешней ссылкой. */
export function ProfileDialog({ open, onClose }: ProfileDialogProps) {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const { t } = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setNickname(user?.nickname ?? '');
  }, [open, user?.nickname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  const saveNickname = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const next = nickname.trim().replace(/\s+/g, ' ');
    if (!next || next === user.nickname) return;
    setBusy(true);
    try {
      const { user: updated } = await api.auth.patchMe({ nickname: next });
      setUser(updated);
      toast.success(t('profile.saved'));
    } catch (error) {
      toast.error(t('profile.saveFailed'), humanizeApiError(error));
    } finally {
      setBusy(false);
    }
  };

  const pickAvatar = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    if (!IMAGE_TYPES.has(file.type)) {
      toast.error(t('profile.avatarType'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error(t('profile.fileTooBig'));
      return;
    }
    setBusy(true);
    try {
      const { user: updated } = await api.files.uploadAvatar(file);
      setUser(updated);
      toast.success(t('profile.avatarUpdated'));
    } catch (error) {
      toast.error(t('profile.avatarFailed'), humanizeApiError(error));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removeAvatar = async (): Promise<void> => {
    if (!user.avatar_url) return;
    setBusy(true);
    try {
      const { user: updated } = await api.auth.patchMe({ avatar_url: '' });
      setUser(updated);
      toast.success(t('profile.avatarRemoved'));
    } catch (error) {
      toast.error(t('profile.avatarFailed'), humanizeApiError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
      <div className="modal__backdrop" onClick={onClose} />
      <div className="modal__panel modal__panel--narrow">
        <header className="modal__head">
          <h2 id="profile-title" className="modal__title">{t('profile.title')}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            <IconClose size={18} />
          </button>
        </header>
        <div className="modal__body profile">
          <div className="profile__avatar">
            <Avatar id={user.id} name={user.nickname} src={user.avatar_url} size={96} />
            <input
              ref={fileRef}
              className="profile__file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              aria-label={t('profile.changeAvatar')}
              onChange={(event) => void pickAvatar(event.target.files?.[0])}
            />
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => fileRef.current?.click()}>
              {t('profile.changeAvatar')}
            </button>
            {user.avatar_url ? (
              <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void removeAvatar()}>
                {t('profile.removeAvatar')}
              </button>
            ) : null}
          </div>
          <form className="profile__form" onSubmit={(event) => void saveNickname(event)}>
            <label className="field">
              <span className="field__label">{t('auth.nickname')}</span>
              <input
                className="field__input"
                value={nickname}
                maxLength={64}
                disabled={busy}
                onChange={(event) => setNickname(event.target.value)}
              />
            </label>
            <label className="field">
              <span className="field__label">{t('common.email')}</span>
              <input className="field__input" value={user.email} readOnly />
            </label>
            <button type="submit" className="btn btn--primary" disabled={busy || nickname.trim() === user.nickname}>
              {t('profile.save')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
