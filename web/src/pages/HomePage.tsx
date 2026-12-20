import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AuthShowcase } from '../components/auth/AuthShowcase';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { AndroidDownloadLink } from '../components/AndroidDownloadLink';
import { IconSpinner } from '../components/Icons';
import { useT } from '../i18n';
import { applySeo } from '../lib/seo';
import { useAuthStore } from '../store/auth';
import { ChatPage } from './ChatPage';

/** Корень: чат для авторизованных, витрина продукта для гостей (SEO). */
export function HomePage() {
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const { t } = useT();

  useEffect(() => {
    if (user) return;
    applySeo({
      title: t('meta.title'),
      description: t('meta.description'),
      path: '/',
      imagePath: '/screenshots/chat.png',
      imageAlt: t('meta.ogImageAlt'),
    });
  }, [user, t]);

  if (user) return <ChatPage />;

  if (status === 'idle' || status === 'loading') {
    return (
      <div className="splash">
        <IconSpinner size={28} />
        <p>{t('session.loading')}</p>
      </div>
    );
  }

  return (
    <div className="auth">
      <div className="auth__lang">
        <LanguageSwitch />
      </div>
      <div className="auth__layout">
        <div className="auth__card">
          <div className="auth__brand">
            <h1 className="auth__title">Ababawa</h1>
            <p className="auth__slogan">{t('auth.slogan')}</p>
          </div>
          <p className="auth__subtitle">{t('landing.lead')}</p>
          <Link to="/login" className="btn btn--primary btn--block">
            {t('auth.signIn')}
          </Link>
          <Link to="/register" className="btn btn--ghost btn--block">
            {t('auth.registerLink')}
          </Link>
          <AndroidDownloadLink />
        </div>
        <AuthShowcase />
      </div>
    </div>
  );
}
