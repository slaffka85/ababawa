import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { UUID } from '../../lib/types';
import { useChatStore } from '../../store/chat';
import { useT } from '../../i18n';
import { IconPaperclip, IconSend } from '../Icons';

/** Лимит контракта: текст сообщения ≤ 4000 символов. */
const MAX_LENGTH = 4000;
const COUNTER_VISIBLE_FROM = 3600;
const MAX_TEXTAREA_HEIGHT = 160;

interface ComposerProps {
  conversationId: UUID;
}

export function Composer({ conversationId }: ComposerProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const sendMessage = useChatStore((state) => state.sendMessage);
  const sendFile = useChatStore((state) => state.sendFile);
  const noteLocalTyping = useChatStore((state) => state.noteLocalTyping);
  const { t } = useT();

  // Черновик не переносим между диалогами.
  useEffect(() => {
    setValue('');
    setUploading(false);
    textareaRef.current?.focus();
  }, [conversationId]);

  // Автовысота textarea.
  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
  }, [value]);

  const submit = (): void => {
    const text = value.trim();
    if (!text) return;
    void sendMessage(conversationId, text);
    setValue('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter') return;
    // Enter — отправить, Shift+Enter — перенос строки.
    if (event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  };

  const attach = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setUploading(true);
    try {
      await sendFile(conversationId, file);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleChange = (next: string): void => {
    setValue(next);
    if (next.trim().length > 0) noteLocalTyping(conversationId);
  };

  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <input
        ref={fileRef}
        className="profile__file"
        type="file"
        aria-label={t('profile.attach')}
        onChange={(event) => void attach(event.target.files?.[0])}
      />
      <button
        type="button"
        className="icon-btn composer__attach"
        title={t('profile.attach')}
        aria-label={t('profile.attach')}
        disabled={uploading}
        onClick={() => fileRef.current?.click()}
      >
        <IconPaperclip size={18} />
      </button>
      <textarea
        ref={textareaRef}
        className="composer__input"
        value={value}
        rows={1}
        maxLength={MAX_LENGTH}
        placeholder={uploading ? t('profile.uploading') : t('chat.composePlaceholder')}
        disabled={uploading}
        aria-label={t('chat.composeLabel')}
        onChange={(event) => handleChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />

      <div className="composer__side">
        {value.length >= COUNTER_VISIBLE_FROM ? (
          <span className={`composer__counter${value.length >= MAX_LENGTH ? ' composer__counter--limit' : ''}`}>
            {value.length}/{MAX_LENGTH}
          </span>
        ) : null}
        <button
          type="submit"
          className="composer__send"
          disabled={value.trim().length === 0}
          aria-label={t('chat.send')}
          title={t('chat.sendTitle')}
        >
          <IconSend size={19} />
        </button>
      </div>
    </form>
  );
}
