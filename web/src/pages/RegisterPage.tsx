import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { AndroidDownloadLink } from '../components/AndroidDownloadLink';
import { IconSpinner } from '../components/Icons';
import { useT } from '../i18n';
import { applyNoIndex } from '../lib/seo';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Контракт: 422 при пароле короче 8 символов. */
const MIN_PASSWORD_LENGTH = 8;

interface FieldErrors {
  email?: string;
  nickname?: string;
  password?: string;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const register = useAuthStore((state) => state.register);
  const user = useAuthStore((state) => state.user);
  const error = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);

  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const { t } = useT();

  useEffect(() => {
    applyNoIndex();
  }, []);

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  useEffect(() => () => clearError(), [clearError]);

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!email.trim()) nextErrors.email = t('auth.emailRequired');
    else if (!EMAIL_RE.test(email.trim())) nextErrors.email = t('auth.emailInvalid');
    if (!nickname.trim()) nextErrors.nickname = t('auth.nicknameRequired');
    if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = t('auth.passwordMin', { count: MIN_PASSWORD_LENGTH });
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const ok = await register(email, nickname, password);
    setSubmitting(false);
    // Аккаунт создан, но токенов ещё нет: код из письма вводится на /verify-email.
    if (ok) navigate('/verify-email', { replace: true });
  };

  const resetError = (): void => {
    if (error) clearError();
  };

  return (
    <div className="auth">
      <div className="auth__lang">
        <LanguageSwitch />
      </div>
      <form className="auth__card" onSubmit={handleSubmit} noValidate>
        <h1 className="auth__title">{t('auth.registerTitle')}</h1>
        <p className="auth__subtitle">{t('auth.registerSubtitle')}</p>

        {error ? <p className="auth__error">{error}</p> : null}

        <label className="field">
          <span className="field__label">{t('auth.nickname')}</span>
          <input
            className={`field__input${fieldErrors.nickname ? ' field__input--invalid' : ''}`}
            type="text"
            value={nickname}
            autoComplete="nickname"
            placeholder="nickname"
            onChange={(event) => {
              setNickname(event.target.value);
              resetError();
            }}
          />
          {fieldErrors.nickname ? (
            <span className="field__hint field__hint--error">{fieldErrors.nickname}</span>
          ) : null}
        </label>

        <label className="field">
          <span className="field__label">{t('common.email')}</span>
          <input
            className={`field__input${fieldErrors.email ? ' field__input--invalid' : ''}`}
            type="email"
            value={email}
            autoComplete="email"
            placeholder="you@example.com"
            onChange={(event) => {
              setEmail(event.target.value);
              resetError();
            }}
          />
          {fieldErrors.email ? <span className="field__hint field__hint--error">{fieldErrors.email}</span> : null}
        </label>

        <label className="field">
          <span className="field__label">{t('common.password')}</span>
          <input
            className={`field__input${fieldErrors.password ? ' field__input--invalid' : ''}`}
            type="password"
            value={password}
            autoComplete="new-password"
            placeholder={t('auth.passwordPlaceholder', { count: MIN_PASSWORD_LENGTH })}
            onChange={(event) => {
              setPassword(event.target.value);
              resetError();
            }}
          />
          {fieldErrors.password ? (
            <span className="field__hint field__hint--error">{fieldErrors.password}</span>
          ) : null}
        </label>

        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? <IconSpinner size={18} /> : null}
          {t('auth.createAccount')}
        </button>

        <p className="auth__footer">
          {t('auth.hasAccount')} <Link to="/login">{t('auth.signIn')}</Link>
        </p>
        <AndroidDownloadLink />
      </form>
    </div>
  );
}
