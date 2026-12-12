import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CodeInput } from '../components/auth/CodeInput';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { IconSpinner } from '../components/Icons';
import { useT } from '../i18n';
import { applyNoIndex } from '../lib/seo';
import { useAuthStore } from '../store/auth';
import { readRememberedEmail } from '../lib/api';
import { toast } from '../store/toast';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_LENGTH = 6;
const MIN_PASSWORD = 8;

type Phase = 'email' | 'reset';

/**
 * Сброс пароля: адрес → код из письма + новый пароль.
 *
 * <p>Ответ на запрос кода не раскрывает, зарегистрирован ли адрес: сервер
 * отвечает одинаково, поэтому и текст нейтральный («если адрес существует»).
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const forgotPassword = useAuthStore((state) => state.forgotPassword);
  const resetPassword = useAuthStore((state) => state.resetPassword);
  const { t } = useT();

  useEffect(() => {
    applyNoIndex();
  }, []);

  const [phase, setPhase] = useState<Phase>('email');
  // Если вход уже запоминали, адрес подставлен — останется только получить код.
  const [email, setEmail] = useState(() => readRememberedEmail());
  const [emailError, setEmailError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKind, setNoticeKind] = useState<'info' | 'success'>('info');
  const [submitting, setSubmitting] = useState(false);
  const [resendLeft, setResendLeft] = useState(0);
  const [expiresLeft, setExpiresLeft] = useState(0);
  const [devCode, setDevCode] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setResendLeft((value) => (value > 0 ? value - 1 : 0));
      setExpiresLeft((value) => (value > 0 ? value - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const requestCode = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) {
      setEmailError(t('auth.emailInvalid'));
      return;
    }
    setEmailError(null);
    setNotice(null);
    setSubmitting(true);
    const outcome = await forgotPassword(value);
    setSubmitting(false);

    setResendLeft(Math.max(0, outcome.resendIn));
    setExpiresLeft(Math.max(0, outcome.expiresIn));
    setDevCode(outcome.devCode);
    if (!outcome.ok) {
      setNoticeKind('info');
      setNotice(outcome.message ?? t('auth.sendFailed'));
      return;
    }
    setPhase('reset');
    setNoticeKind('success');
    setNotice(t('auth.sentIfExists'));
  };

  const submitReset = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const digits = code.replace(/\D/g, '');
    if (digits.length !== CODE_LENGTH) {
      setNoticeKind('info');
      setNotice(t('auth.enterDigits', { count: CODE_LENGTH }));
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setPasswordError(t('auth.passwordTooShort', { count: MIN_PASSWORD }));
      return;
    }
    if (password !== confirm) {
      setPasswordError(t('auth.passwordMismatch'));
      return;
    }
    setPasswordError(null);
    setNotice(null);
    setSubmitting(true);
    const outcome = await resetPassword(email.trim().toLowerCase(), digits, password);
    setSubmitting(false);
    if (!outcome.ok) {
      setNoticeKind('info');
      setNotice(outcome.message ?? t('auth.resetFailed'));
      return;
    }
    toast.success(t('auth.passwordUpdated'), t('auth.passwordUpdatedHint'));
    // Адрес передаём форме входа: после сброса не нужно вводить его заново.
    navigate('/login', { replace: true, state: { email: email.trim().toLowerCase() } });
  };

  const resendCode = async (): Promise<void> => {
    if (submitting || resendLeft > 0) return;
    setSubmitting(true);
    const outcome = await forgotPassword(email.trim().toLowerCase());
    setSubmitting(false);
    setResendLeft(Math.max(0, outcome.resendIn));
    setExpiresLeft(Math.max(0, outcome.expiresIn));
    setDevCode(outcome.devCode);
    setNoticeKind(outcome.ok ? 'success' : 'info');
    setNotice(outcome.ok ? t('auth.resent') : outcome.message ?? t('auth.sendFailed'));
  };

  return (
    <div className="auth">
      <div className="auth__lang">
        <LanguageSwitch />
      </div>
      <form className="auth__card" onSubmit={phase === 'email' ? requestCode : submitReset} noValidate>
        <h1 className="auth__title">{t('auth.resetTitle')}</h1>
        <p className="auth__subtitle">
          {phase === 'email' ? t('auth.resetSubtitle') : t('auth.resetFor', { email })}
        </p>

        {notice ? (
          <p className={`auth__info${noticeKind === 'success' ? ' auth__info--success' : ''}`}>{notice}</p>
        ) : null}

        {phase === 'email' ? (
          <>
            <label className="field">
              <span className="field__label">{t('common.email')}</span>
              <input
                className={`field__input${emailError ? ' field__input--invalid' : ''}`}
                type="email"
                value={email}
                autoComplete="email"
                placeholder="you@example.com"
                onChange={(event) => {
                  setEmail(event.target.value);
                  setEmailError(null);
                }}
              />
              {emailError ? <span className="field__hint field__hint--error">{emailError}</span> : null}
            </label>

            <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
              {submitting ? <IconSpinner size={18} /> : null}
              {t('auth.sendCode')}
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span className="field__label">{t('auth.codeFromEmail')}</span>
              <CodeInput
                value={code}
                length={CODE_LENGTH}
                autoFocus
                disabled={submitting}
                onChange={setCode}
              />
            </label>

            {devCode ? (
              <p className="auth__info">{t('auth.devCode', { code: devCode })}</p>
            ) : null}

            {expiresLeft > 0 ? (
              <p className="verify__hint">{t('auth.codeStillValid', { time: formatSeconds(expiresLeft) })}</p>
            ) : null}

            <label className="field">
              <span className="field__label">{t('auth.newPassword')}</span>
              <input
                className={`field__input${passwordError ? ' field__input--invalid' : ''}`}
                type="password"
                value={password}
                autoComplete="new-password"
                placeholder="••••••••"
                onChange={(event) => {
                  setPassword(event.target.value);
                  setPasswordError(null);
                }}
              />
            </label>

            <label className="field">
              <span className="field__label">{t('auth.repeatPassword')}</span>
              <input
                className="field__input"
                type="password"
                value={confirm}
                autoComplete="new-password"
                placeholder="••••••••"
                onChange={(event) => {
                  setConfirm(event.target.value);
                  setPasswordError(null);
                }}
              />
              {passwordError ? <span className="field__hint field__hint--error">{passwordError}</span> : null}
            </label>

            <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
              {submitting ? <IconSpinner size={18} /> : null}
              {t('auth.changePassword')}
            </button>

            <button
              type="button"
              className="btn btn--ghost btn--block"
              onClick={() => {
                setPhase('email');
                setCode('');
                setPassword('');
                setConfirm('');
                setNotice(null);
              }}
              disabled={submitting}
            >
              {t('auth.changeAddress')}
            </button>

            <button
              type="button"
              className="btn btn--ghost btn--block"
              onClick={() => void resendCode()}
              disabled={submitting || resendLeft > 0}
            >
              {resendLeft > 0 ? t('auth.resendIn', { seconds: resendLeft }) : t('auth.resend')}
            </button>
          </>
        )}

        <p className="auth__footer">
          {t('auth.remembered')} <Link to="/login">{t('auth.signIn')}</Link>
        </p>
      </form>
    </div>
  );
}

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
