import { useT, useLocaleStore } from '../i18n';
import type { Locale } from '../i18n';

const OPTIONS: Array<{ locale: Locale; label: string; title: string }> = [
  { locale: 'ru', label: 'RU', title: 'Русский' },
  { locale: 'en', label: 'EN', title: 'English' },
];

/** Компактный переключатель RU/EN на страницах до входа. Выбор остаётся в браузере. */
export function LanguageSwitch() {
  const { t } = useT();
  const locale = useLocaleStore((state) => state.locale);
  const setLocale = useLocaleStore((state) => state.setLocale);
  return (
    <div className="lang-switch" role="group" aria-label={t('lang.group')}>
      {OPTIONS.map((option) => (
        <button
          key={option.locale}
          type="button"
          className="lang-switch__btn"
          aria-pressed={locale === option.locale}
          title={option.title}
          onClick={() => setLocale(option.locale)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
