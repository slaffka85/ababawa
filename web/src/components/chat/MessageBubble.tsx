import { memo, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Avatar } from '../Avatar';
import { useT } from '../../i18n';
import { fetchAuthedBlob, humanizeApiError } from '../../lib/api';
import { useAuthedMedia } from '../../lib/authed-media';
import { formatTime } from '../../lib/format';
import type { FileAttachment } from '../../lib/types';
import type { ChatMessage } from '../../store/chat';
import { toast } from '../../store/toast';
import {
  IconAlert,
  IconCheck,
  IconCheckDouble,
  IconClock,
  IconPaperclip,
  IconPencil,
  IconTrash,
} from '../Icons';

const MAX_LENGTH = 4000;

interface MessageBubbleProps {
  message: ChatMessage;
  isMine: boolean;
  showAuthor: boolean;
  authorName: string;
  authorAvatar?: string | null;
  readByPeer: boolean;
  onRetry: (messageId: string) => void;
  onEdit?: (messageId: string, body: string) => Promise<void>;
  onDelete?: (messageId: string) => void;
  onOpenAuthor?: () => void;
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
  onEdit,
  onDelete,
  onOpenAuthor,
}: MessageBubbleProps) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.body);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const deleted = Boolean(message.deleted_at);
  const canAct = isMine && !deleted && message.status === 'sent' && !message.id.startsWith('local:');
  const canEdit = canAct && message.kind === 'text' && Boolean(onEdit);
  const canDelete = canAct && (message.kind === 'text' || message.kind === 'file') && Boolean(onDelete);

  useEffect(() => {
    if (!editing) setDraft(message.body);
  }, [editing, message.body]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const save = async (): Promise<void> => {
    const text = draft.trim();
    if (!text || !onEdit) return;
    if (text === message.body) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onEdit(message.id, text);
      setEditing(false);
    } catch {
      // тост уже показал стор
    } finally {
      setSaving(false);
    }
  };

  const onEditKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setEditing(false);
      return;
    }
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void save();
  };

  if (message.kind === 'system' || message.kind === 'call') {
    return (
      <div className="msg-system">
        <span>{message.body}</span>
      </div>
    );
  }

  return (
    <div className={`msg${isMine ? ' msg--mine' : ' msg--theirs'}${showAuthor ? ' msg--start' : ''}${deleted ? ' msg--deleted' : ''}`}>
      <div className="msg__gutter">
        {!isMine && showAuthor ? (
          onOpenAuthor ? (
            <button type="button" className="msg__avatar-btn" onClick={onOpenAuthor} aria-label={authorName}>
              <Avatar id={message.sender_id} name={authorName} src={authorAvatar} size={32} />
            </button>
          ) : (
            <Avatar id={message.sender_id} name={authorName} src={authorAvatar} size={32} />
          )
        ) : null}
      </div>

      <div className="msg__column">
        {!isMine && showAuthor ? (
          onOpenAuthor ? (
            <button type="button" className="msg__author msg__author--btn" onClick={onOpenAuthor}>
              {authorName}
            </button>
          ) : (
            <span className="msg__author">{authorName}</span>
          )
        ) : null}
        <div className={`msg__bubble${message.status === 'failed' ? ' msg__bubble--failed' : ''}${deleted ? ' msg__bubble--deleted' : ''}`}>
          {deleted ? (
            <span className="msg__deleted">{t('chat.messageDeleted')}</span>
          ) : editing ? (
            <div className="msg__edit">
              <textarea
                ref={inputRef}
                className="msg__edit-input"
                value={draft}
                maxLength={MAX_LENGTH}
                rows={2}
                disabled={saving}
                aria-label={t('chat.editing')}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onEditKey}
              />
              <div className="msg__edit-actions">
                <button type="button" className="btn btn--ghost btn--tiny" disabled={saving} onClick={() => setEditing(false)}>
                  {t('chat.cancelEdit')}
                </button>
                <button type="button" className="btn btn--primary btn--tiny" disabled={saving || !draft.trim()} onClick={() => void save()}>
                  {t('chat.saveEdit')}
                </button>
              </div>
            </div>
          ) : message.kind === 'file' && message.file ? (
            <FileCard file={message.file} />
          ) : (
            message.body
          )}
        </div>
        <div className="msg__meta">
          <span className="msg__time">{formatTime(message.created_at)}</span>
          {message.edited_at && !deleted ? <span className="msg__edited">{t('chat.edited')}</span> : null}
          {isMine && !deleted ? <DeliveryStatus message={message} readByPeer={readByPeer} /> : null}
          {isMine && message.status === 'failed' ? (
            <button type="button" className="msg__retry" onClick={() => onRetry(message.id)}>
              {t('chat.retry')}
            </button>
          ) : null}
          {canEdit || canDelete ? (
            <span className="msg__actions" aria-label={t('chat.messageActions')}>
              {canEdit ? (
                <button type="button" className="msg__action" title={t('chat.edit')} aria-label={t('chat.edit')} onClick={() => setEditing(true)}>
                  <IconPencil size={13} />
                </button>
              ) : null}
              {canDelete ? (
                <button
                  type="button"
                  className="msg__action"
                  title={t('chat.deleteMessage')}
                  aria-label={t('chat.deleteMessage')}
                  onClick={() => {
                    if (window.confirm(t('chat.deleteMessageConfirm'))) onDelete?.(message.id);
                  }}
                >
                  <IconTrash size={13} />
                </button>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
});
