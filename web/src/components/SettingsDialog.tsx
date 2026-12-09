import { useEffect, useState } from 'react';
import { useLocaleStore, useT } from '../i18n';
import type { Locale } from '../i18n';
import { IconCheck, IconClose, IconSettings } from './Icons';

const LANGUAGES: Array<{ locale: Locale; label: string }> = [
  { locale: 'ru', label: 'Русский' },
  { locale: 'en', label: 'English' },
];

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Настройки клиента. Язык хранится в браузере и не требует входа. */
export function SettingsDialog({ open, onClose }: SettingsDialogProps) {
  const { t, locale } = useT();
  const setLocale = useLocaleStore((state) => state.setLocale);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="modal__backdrop" onClick={onClose} />
      <div className="modal__panel modal__panel--narrow">
        <header className="modal__head">
          <h2 id="settings-title" className="modal__title">{t('settings.title')}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            <IconClose size={18} />
          </button>
        </header>
        <div className="modal__body settings">
          <section className="settings__section">
            <h3 className="settings__label">{t('settings.language')}</h3>
            <p className="settings__hint">{t('settings.languageHint')}</p>
            <div className="settings__choices" role="radiogroup" aria-label={t('lang.group')}>
              {LANGUAGES.map((option) => {
                const selected = locale === option.locale;
                return (
                  <button
                    key={option.locale}
                    type="button"
                    role="radio"
                    className="settings__choice"
                    aria-checked={selected}
                    onClick={() => setLocale(option.locale)}
                  >
                    <span>{option.label}</span>
                    {selected ? <IconCheck size={16} /> : null}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/** Кнопка, которая открывает настройки. Диалог живёт рядом с кнопкой. */
export function SettingsButton({ labeled = false }: { labeled?: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={labeled ? 'settings-open' : 'icon-btn'}
        title={t('settings.open')}
        aria-label={t('settings.open')}
        onClick={() => setOpen(true)}
      >
        <IconSettings size={18} />
        {labeled ? <span>{t('settings.open')}</span> : null}
      </button>
      <SettingsDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
