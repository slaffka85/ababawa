import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Avatar } from '../Avatar';
import { api, humanizeApiError, MAX_FILE_BYTES } from '../../lib/api';
import { useAuthStore } from '../../store/auth';
import { toast } from '../../store/toast';
import { useT } from '../../i18n';
import { IconClose } from '../Icons';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_BIO = 160;

function normalizeBio(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Пустая строка — очистить. null — номер не из 7–15 цифр. */
function normalizePhone(value: string): string | null {
  const compact = value.trim().replace(/[\s().-]/g, '');
  if (!compact) return '';
  const plus = compact.startsWith('+');
  const digits = plus ? compact.slice(1) : compact;
  if (!/^\d{7,15}$/.test(digits)) return null;
  return plus ? `+${digits}` : digits;
}

function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Пустая строка — очистить. null — дата невозможна, раньше 1900 или в будущем. */
function normalizeBirthDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed) || trimmed < '1900-01-01' || trimmed > todayIso()) return null;
  const [year, month, day] = trimmed.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return trimmed;
}

function profileDirty(
  nickname: string,
  bio: string,
  phone: string,
  birthDate: string,
  saved: { nickname: string; bio: string | null; phone: string | null; birth_date: string | null },
): boolean {
  const nextName = nickname.trim().replace(/\s+/g, ' ');
  if (!nextName) return false;
  return nextName !== saved.nickname
    || normalizeBio(bio) !== (saved.bio ?? '')
    || phone.trim() !== (saved.phone ?? '')
    || birthDate !== (saved.birth_date ?? '');
}

interface ProfileDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Свой профиль: никнейм, подпись, телефон, дата рождения и фото. */
export function ProfileDialog({ open, onClose }: ProfileDialogProps) {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const { t } = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [birthDate, setBirthDate] = useState(user?.birth_date ?? '');
  const [phoneError, setPhoneError] = useState('');
  const [birthError, setBirthError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNickname(user?.nickname ?? '');
    setBio(user?.bio ?? '');
    setPhone(user?.phone ?? '');
    setBirthDate(user?.birth_date ?? '');
    setPhoneError('');
    setBirthError('');
  }, [open, user?.nickname, user?.bio, user?.phone, user?.birth_date]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  const saveProfile = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const nextName = nickname.trim().replace(/\s+/g, ' ');
    const nextBio = normalizeBio(bio);
    const nextPhone = normalizePhone(phone);
    const nextBirth = normalizeBirthDate(birthDate);
    setPhoneError(nextPhone === null ? t('profile.phoneInvalid') : '');
    setBirthError(nextBirth === null ? t('profile.birthDateInvalid') : '');
    if (!nextName || nextPhone === null || nextBirth === null) return;
    const nameChanged = nextName !== user.nickname;
    const bioChanged = nextBio !== (user.bio ?? '');
    const phoneChanged = nextPhone !== (user.phone ?? '');
    const birthChanged = nextBirth !== (user.birth_date ?? '');
    if (!nameChanged && !bioChanged && !phoneChanged && !birthChanged) return;
    setBusy(true);
    try {
      const { user: updated } = await api.auth.patchMe({
        ...(nameChanged ? { nickname: nextName } : {}),
        ...(bioChanged ? { bio: nextBio } : {}),
        ...(phoneChanged ? { phone: nextPhone } : {}),
        ...(birthChanged ? { birth_date: nextBirth } : {}),
      });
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
          <form className="profile__form" onSubmit={(event) => void saveProfile(event)}>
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
              <span className="field__label">{t('profile.bio')}</span>
              <textarea
                className="field__input"
                value={bio}
                maxLength={MAX_BIO}
                rows={3}
                disabled={busy}
                placeholder={t('profile.bioPlaceholder')}
                onChange={(event) => setBio(event.target.value)}
              />
              <span className="field__hint">{bio.length}/{MAX_BIO}</span>
            </label>
            <label className="field">
              <span className="field__label">{t('profile.phone')}</span>
              <input
                className={`field__input${phoneError ? ' field__input--invalid' : ''}`}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                maxLength={24}
                disabled={busy}
                placeholder={t('profile.phonePlaceholder')}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (phoneError) setPhoneError('');
                }}
              />
              {phoneError ? <span className="field__hint field__hint--error">{phoneError}</span> : null}
            </label>
            <label className="field">
              <span className="field__label">{t('profile.birthDate')}</span>
              <input
                className={`field__input${birthError ? ' field__input--invalid' : ''}`}
                type="date"
                autoComplete="bday"
                value={birthDate}
                min="1900-01-01"
                max={todayIso()}
                disabled={busy}
                onChange={(event) => {
                  setBirthDate(event.target.value);
                  if (birthError) setBirthError('');
                }}
              />
              {birthError ? <span className="field__hint field__hint--error">{birthError}</span> : null}
            </label>
            <label className="field">
              <span className="field__label">{t('common.email')}</span>
              <input className="field__input" value={user.email} readOnly />
            </label>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={busy || !profileDirty(nickname, bio, phone, birthDate, user)}
            >
              {t('profile.save')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
