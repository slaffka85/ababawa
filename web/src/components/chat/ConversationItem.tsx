import { memo } from 'react';
import { Avatar, GroupAvatar } from '../Avatar';
import { useT } from '../../i18n';
import type { ConversationView, UUID } from '../../lib/types';
import {
  conversationTitle,
  directPeer,
  formatListTimestamp,
  messagePreview,
} from '../../lib/format';
import { useChatStore } from '../../store/chat';
import { IconTrash } from '../Icons';

interface ConversationItemProps {
  view: ConversationView;
  myUserId: UUID;
  active: boolean;
  onSelect: (conversationId: UUID) => void;
  onDelete: (conversationId: UUID) => void;
}

export const ConversationItem = memo(function ConversationItem({
  view,
  myUserId,
  active,
  onSelect,
  onDelete,
}: ConversationItemProps) {
  const conversationId = view.conversation.id;
  const peer = directPeer(view, myUserId);
  const title = conversationTitle(view, myUserId);
  const isGroup = view.conversation.kind === 'group';
  const presence = useChatStore((state) => (peer ? state.presence[peer.id]?.status : undefined));
  const online = presence === 'online';
  const away = presence === 'away';
  const typingUsers = useChatStore((state) => state.typing[conversationId]);
  const { t } = useT();

  const someoneTyping = Object.keys(typingUsers ?? {}).length > 0;
  const lastMessage = view.last_message;

  let preview: string;
  if (someoneTyping) {
    preview = t('chat.typing');
  } else if (!lastMessage) {
    preview = t('chat.noMessages');
  } else if (lastMessage.deleted_at) {
    preview = t('chat.messageDeleted');
  } else if (lastMessage.kind === 'call') {
    preview = t('chat.callPreview');
  } else if (lastMessage.kind === 'file') {
    const label = t('profile.filePreview', { name: messagePreview(lastMessage.body) });
    const author = lastMessage.sender_id === myUserId ? t('common.you') : isGroup
      ? view.members.find((member) => member.id === lastMessage.sender_id)?.nickname ?? t('chat.memberName')
      : '';
    preview = author ? `${author}: ${label}` : label;
  } else {
    const author = lastMessage.sender_id === myUserId ? t('common.you') : isGroup
      ? view.members.find((member) => member.id === lastMessage.sender_id)?.nickname ?? t('chat.memberName')
      : '';
    preview = author ? `${author}: ${messagePreview(lastMessage.body)}` : messagePreview(lastMessage.body);
  }

  const unread = view.unread_count;

  return (
    <div className={`conv-wrap${active ? ' conv-wrap--active' : ''}`}>
      <button
        type="button"
        className={`conv${active ? ' conv--active' : ''}${unread > 0 ? ' conv--unread' : ''}`}
        onClick={() => onSelect(conversationId)}
      >
        {isGroup ? (
          <GroupAvatar
            id={conversationId}
            name={title}
            people={view.members.filter((member) => member.id !== myUserId)}
          />
        ) : (
          <Avatar id={peer?.id ?? conversationId} name={title} src={peer?.avatar_url} online={online} away={away} />
        )}
        <span className="conv__main">
          <span className="conv__row">
            <span className="conv__title">{title}</span>
            <span className="conv__time">
              {formatListTimestamp(lastMessage?.created_at ?? view.conversation.last_message_at)}
            </span>
          </span>
          <span className="conv__row">
            <span className={`conv__preview${someoneTyping ? ' conv__preview--typing' : ''}`}>{preview}</span>
            {unread > 0 ? <span className="conv__badge">{unread > 99 ? '99+' : unread}</span> : null}
          </span>
        </span>
      </button>
      <button
        type="button"
        className="icon-btn icon-btn--tiny conv__delete"
        title={t('chat.deleteChat')}
        aria-label={t('chat.deleteChat')}
        onClick={() => {
          if (window.confirm(t('chat.deleteChatConfirm'))) onDelete(conversationId);
        }}
      >
        <IconTrash size={15} />
      </button>
    </div>
  );
});
