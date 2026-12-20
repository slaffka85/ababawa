import { useT } from '../i18n';
import { ANDROID_APK_URL, isAndroidAppWebView } from '../lib/android-app';
import { IconDownload } from './Icons';

interface AndroidDownloadLinkProps {
  variant?: 'auth' | 'settings';
}

/** Ссылка на APK. Внутри Android-обёртки не показывается. */
export function AndroidDownloadLink({ variant = 'auth' }: AndroidDownloadLinkProps) {
  const { t } = useT();
  if (isAndroidAppWebView()) return null;

  if (variant === 'settings') {
    return (
      <section className="settings__section">
        <h3 className="settings__label">{t('android.app')}</h3>
        <p className="settings__hint">{t('android.downloadHint')}</p>
        <a className="btn btn--ghost btn--block" href={ANDROID_APK_URL} rel="noopener noreferrer">
          <IconDownload size={16} />
          {t('android.download')}
        </a>
      </section>
    );
  }

  return (
    <p className="auth__download">
      <a href={ANDROID_APK_URL} rel="noopener noreferrer">
        {t('android.download')}
      </a>
    </p>
  );
}
