import { useT } from '../../i18n';

/** Индикатор «печатает…» — три точки с CSS-анимацией. */
export function TypingIndicator() {
  const { t } = useT();
  return (
    <div className="typing" aria-label={t('chat.typingAria')}>
      <span className="typing__dot" />
      <span className="typing__dot" />
      <span className="typing__dot" />
    </div>
  );
}
