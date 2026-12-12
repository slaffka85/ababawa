import { memo, useState } from 'react';
import { Avatar } from '../Avatar';
import { useT } from '../../i18n';
import { fetchAuthedBlob, humanizeApiError } from '../../lib/api';
import { useAuthedMedia } from '../../lib/authed-media';
import { formatTime } from '../../lib/format';
import type { FileAttachment } from '../../lib/types';
import type { ChatMessage } from '../../store/chat';
import { toast } from '../../store/toast';
import { IconAlert, IconCheck, IconCheckDouble, IconClock, IconPaperclip } from '../Icons';

interface MessageBubbleProps {
  message: ChatMessage;
  isMine: boolean;
  showAuthor: boolean;
  authorName: string;
  authorAvatar?: string | null;
  readByPeer: boolean;
  onRetry: (messageId: string) => void;
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

function FileCard({ file }: { file: FileAttachment }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const preview = useAuthedMedia(
    file.content_type.startsWith('image/') ? `/api/v1/blobs/${file.id}` : null,
  );

  const download = async (): Promise<void> => {
    setBusy(true);
    try {
      const blob = await fetchAuthedBlob(`/api/v1/blobs/${file.id}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (error) {
      toast.error(t('profile.downloadFailed'), humanizeApiError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="file-card">
      {preview ? <img className="file-card__preview" src={preview} alt="" /> : null}
      <button type="button" className="file-card__row" disabled={busy} onClick={() => void download()}>
        <IconPaperclip size={16} />
        <span className="file-card__name">{file.name}</span>
        <span className="file-card__size">{formatBytes(file.size_bytes)}</span>
        <span className="file-card__action">{t('profile.download')}</span>
      </button>
    </div>
  );
}

function DeliveryStatus({ message, readByPeer }: { message: ChatMessage; readByPeer: boolean }) {
  const { t } = useT();
  if (message.status === 'pending') {
    return (
      <span className="msg__status" title={t('chat.sending')}>
        <IconClock size={14} />
      </span>
    );
  }
  if (message.status === 'failed') {
    return (
      <span className="msg__status msg__status--failed" title={t('chat.notSent')}>
        <IconAlert size={14} />
      </span>
    );
  }
  return (
    <span className={`msg__status${readByPeer ? ' msg__status--read' : ''}`} title={readByPeer ? t('chat.read') : t('chat.delivered')}>
      {readByPeer ? <IconCheckDouble size={15} /> : <IconCheck size={14} />}
    </span>
  );
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isMine,
  showAuthor,
  authorName,
  authorAvatar,
  readByPeer,
  onRetry,
}: MessageBubbleProps) {
  const { t } = useT();
  // Системные сообщения и записи о звонках показываем по центру.
  if (message.kind === 'system' || message.kind === 'call') {
    return (
      <div className="msg-system">
        <span>{message.body}</span>
      </div>
    );
  }

  return (
    <div className={`msg${isMine ? ' msg--mine' : ' msg--theirs'}${showAuthor ? ' msg--start' : ''}`}>
      <div className="msg__gutter">
        {!isMine && showAuthor ? (
          <Avatar id={message.sender_id} name={authorName} src={authorAvatar} size={32} />
        ) : null}
      </div>

      <div className="msg__column">
        {!isMine && showAuthor ? <span className="msg__author">{authorName}</span> : null}
        <div className={`msg__bubble${message.status === 'failed' ? ' msg__bubble--failed' : ''}`}>
          {message.kind === 'file' && message.file ? <FileCard file={message.file} /> : message.body}
        </div>
        <div className="msg__meta">
          <span className="msg__time">{formatTime(message.created_at)}</span>
          {isMine ? <DeliveryStatus message={message} readByPeer={readByPeer} /> : null}
          {isMine && message.status === 'failed' ? (
            <button type="button" className="msg__retry" onClick={() => onRetry(message.id)}>
              {t('chat.retry')}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
});
