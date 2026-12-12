import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CodeInput } from '../components/auth/CodeInput';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { IconSpinner } from '../components/Icons';
import { useT } from '../i18n';
import { copyToClipboard, readClipboard } from '../lib/clipboard';
import { readPending, savePending } from '../lib/pending';
import { applyNoIndex } from '../lib/seo';
import { useAuthStore } from '../store/auth';

const CODE_LENGTH = 6;

interface LocationState {
  email?: string;
  resendIn?: number;
  expiresIn?: number;
}

/** `a***@example.com` — показываем адрес, но не целиком. */
function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return email;
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Экран подтверждения email.
 *
 * <p>Код приходит письмом; страница принимает его и из `#c=123456` — этот
 * формат остался у писем старого образца, новые письма ссылок не содержат.
 * Кнопка «Вставить из буфера» выручает, когда код скопирован из почтового
 * клиента вручную.
 */
export function VerifyEmailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LocationState;
  const stored = useMemo(() => readPending(), []);

  const verifyEmail = useAuthStore((store) => store.verifyEmail);
  const resendCode = useAuthStore((store) => store.resendCode);
  const error = useAuthStore((store) => store.error);
  const clearError = useAuthStore((store) => store.clearError);
  const { t } = useT();

  useEffect(() => {
    applyNoIndex();
  }, []);

  const [email] = useState(() => (state.email ?? stored?.email ?? '').trim());
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKind, setNoticeKind] = useState<'info' | 'success'>('info');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendLeft, setResendLeft] = useState(() =>
    Math.max(0, Math.round(state.resendIn ?? stored?.resendIn ?? 0)),
  );
  const [expiresLeft, setExpiresLeft] = useState(() =>
    Math.max(0, Math.round(state.expiresIn ?? stored?.expiresIn ?? 0)),
  );
  const [devCode, setDevCode] = useState<string | null>(stored?.devCode ?? null);
  const hashHandled = useRef(false);

  useEffect(() => {
    if (!email) navigate('/register', { replace: true });
  }, [email, navigate]);

  // Код из ссылки старого формата (`#c=`): подставляем и копируем в буфер.
  useEffect(() => {
    if (hashHandled.current) return;
    hashHandled.current = true;
    const params = new URLSearchParams(location.hash.replace(/^#/, ''));
    const fromLetter = (params.get('c') ?? '').replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (fromLetter.length !== CODE_LENGTH) return;
    setCode(fromLetter);
    // Убираем код из адресной строки: он уже в поле ввода.
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    void copyToClipboard(fromLetter).then((copied) => {
      setNoticeKind(copied ? 'success' : 'info');
      setNotice(copied ? t('verify.copied') : t('verify.filledNoClipboard'));
    });
  }, [location.hash]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setResendLeft((value) => (value > 0 ? value - 1 : 0));
      setExpiresLeft((value) => (value > 0 ? value - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const submit = useCallback(async (): Promise<void> => {
    const value = code.replace(/\D/g, '');
    if (value.length !== CODE_LENGTH) {
      setNoticeKind('info');
      setNotice(t('auth.enterDigits', { count: CODE_LENGTH }));
      return;
    }
    setNotice(null);
    setSubmitting(true);
    const ok = await verifyEmail(email, value);
    setSubmitting(false);
    if (ok) navigate('/', { replace: true });
  }, [code, email, navigate, t, verifyEmail]);

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    void submit();
  };

  const pasteFromClipboard = async (): Promise<void> => {
    const text = await readClipboard();
    const digits = (text ?? '').replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (!digits) {
      setNoticeKind('info');
      setNotice(t('verify.clipboardDenied'));
      return;
    }
    setCode(digits);
    if (error) clearError();
    setNoticeKind('success');
    setNotice(t('verify.pasted'));
  };

  const resend = async (): Promise<void> => {
    setResending(true);
    const result = await resendCode(email);
    setResending(false);
    setResendLeft(Math.max(0, Math.round(result.resendIn)));
    if (!result.ok) {
      setNoticeKind('info');
      if (result.message) setNotice(result.message);
      return;
    }
    if (result.expiresIn > 0) setExpiresLeft(Math.round(result.expiresIn));
    if (result.devCode) setDevCode(result.devCode);
    savePending({
      email,
      resendIn: result.resendIn,
      expiresIn: result.expiresIn,
      devCode: result.devCode ?? devCode,
    });
    setNoticeKind('success');
    setNotice(t('verify.mailSent'));
  };

  const copyDevCode = async (value: string): Promise<void> => {
    const copied = await copyToClipboard(value);
    setNoticeKind(copied ? 'success' : 'info');
    setNotice(copied ? t('verify.copied') : t('verify.copyFailed'));
  };

  if (!email) return null;

  return (
    <div className="auth">
      <div className="auth__lang">
        <LanguageSwitch />
      </div>
      <form className="auth__card" onSubmit={handleSubmit} noValidate>
        <h1 className="auth__title">{t('verify.title')}</h1>
        <p className="auth__subtitle">
          {t('verify.sentTo')} <span className="verify__email">{maskEmail(email)}</span>
        </p>

        {error ? <p className="auth__error">{error}</p> : null}
        {notice ? (
          <p className={`auth__info${noticeKind === 'success' ? ' auth__info--success' : ''}`}>{notice}</p>
        ) : null}

        <CodeInput
          value={code}
          length={CODE_LENGTH}
          autoFocus
          disabled={submitting}
          invalid={Boolean(error)}
          onChange={(next) => {
            setCode(next);
            if (error) clearError();
          }}
        />

        {expiresLeft > 0 ? (
          <p className="verify__hint">{t('auth.codeStillValid', { time: formatSeconds(expiresLeft) })}</p>
        ) : null}

        {devCode ? (
          <p className="verify__hint">
            {t('verify.devPrefix')}{' '}
            <code className="verify__code">{devCode}</code>{' '}
            <button
              type="button"
              className="btn btn--tiny"
              onClick={() => void copyDevCode(devCode)}
            >
              {t('verify.copy')}
            </button>
          </p>
        ) : null}

        <div className="verify__row">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => void pasteFromClipboard()}
            disabled={submitting}
          >
            {t('verify.paste')}
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={submitting || code.replace(/\D/g, '').length !== CODE_LENGTH}
          >
            {submitting ? <IconSpinner size={18} /> : null}
            {t('verify.confirm')}
          </button>
        </div>

        <button
          type="button"
          className="btn btn--ghost btn--block"
          onClick={() => void resend()}
          disabled={resending || resendLeft > 0}
        >
          {resending ? <IconSpinner size={16} /> : null}
          {resendLeft > 0 ? t('auth.resendIn', { seconds: resendLeft }) : t('auth.resend')}
        </button>

        <p className="auth__footer">
          {t('verify.wrongAddress')} <Link to="/register">{t('verify.change')}</Link> · {t('verify.already')}{' '}
          <Link to="/login">{t('auth.signIn')}</Link>
        </p>
      </form>
    </div>
  );
}
