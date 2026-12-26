import { Avatar, GroupAvatar } from '../Avatar';
import type { ConversationView, UUID } from '../../lib/types';
import { conversationTitle, directPeer, formatListTimestamp, pluralize } from '../../lib/format';
import { useChatStore } from '../../store/chat';
import { useT } from '../../i18n';
import { IconArrowLeft, IconPhone, IconTrash, IconUsers, IconVideo } from '../Icons';

interface ChatHeaderProps {
  view: ConversationView;
  myUserId: UUID;
  onBack: () => void;
  onToggleMembers: () => void;
  onCall: (kind: 'audio' | 'video') => void;
  onOpenProfile: () => void;
  onDeleteChat: () => void;
}

export function ChatHeader({
  view,
  myUserId,
  onBack,
  onToggleMembers,
  onCall,
  onOpenProfile,
  onDeleteChat,
}: ChatHeaderProps) {
  const conversationId = view.conversation.id;
  const isGroup = view.conversation.kind === 'group';
  const peer = directPeer(view, myUserId);
  const title = conversationTitle(view, myUserId);

  const presence = useChatStore((state) => (peer ? state.presence[peer.id]?.status : undefined));
  const online = presence === 'online';
  const away = presence === 'away';
  const typingUsers = useChatStore((state) => state.typing[conversationId]);
  const { t } = useT();
  const typing = Object.keys(typingUsers ?? {}).length > 0;

  let subtitle: string;
  if (typing) {
    subtitle = t('chat.typing');
  } else if (isGroup) {
    const count = view.members.length;
    const form = pluralize(count, t('chat.memberOne'), t('chat.memberFew'), t('chat.memberMany'));
    subtitle = t('chat.memberCount', { count, form });
  } else if (online) {
    subtitle = t('chat.online');
  } else if (away) {
    subtitle = t('chat.away');
  } else if (peer?.last_seen_at) {
    subtitle = t('chat.lastSeen', { time: formatListTimestamp(peer.last_seen_at) });
  } else {
    subtitle = t('chat.offline');
  }

  return (
    <header className="chat-head">
      <button type="button" className="icon-btn chat-head__back" aria-label={t('chat.back')} onClick={onBack}>
        <IconArrowLeft size={20} />
      </button>

      <button
        type="button"
        className="chat-head__identity"
        title={isGroup ? t('chat.members') : t('profile.viewPeer')}
        onClick={isGroup ? onToggleMembers : onOpenProfile}
      >
        {isGroup ? (
          <GroupAvatar
            id={conversationId}
            name={title}
            people={view.members.filter((member) => member.id !== myUserId)}
            size={40}
          />
        ) : (
          <Avatar id={peer?.id ?? conversationId} name={title} src={peer?.avatar_url} size={40} online={online} away={away} />
        )}

        <div className="chat-head__text">
          <span className="chat-head__title">{title}</span>
          <span className={`chat-head__subtitle${typing ? ' chat-head__subtitle--typing' : ''}`}>
            {subtitle}
          </span>
        </div>
      </button>

      <div className="chat-head__actions">
        {isGroup ? (
          <button type="button" className="icon-btn" title={t('chat.members')} aria-label={t('chat.members')} onClick={onToggleMembers}>
            <IconUsers size={20} />
          </button>
        ) : (
          <>
            <button
              type="button"
              className="icon-btn"
              title={t('call.audio')}
              aria-label={t('call.audio')}
              onClick={() => onCall('audio')}
            >
              <IconPhone size={19} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={t('call.video')}
              aria-label={t('call.video')}
              onClick={() => onCall('video')}
            >
              <IconVideo size={20} />
            </button>
          </>
        )}
        <button
          type="button"
          className="icon-btn"
          title={t('chat.deleteChat')}
          aria-label={t('chat.deleteChat')}
          onClick={() => {
            if (window.confirm(t('chat.deleteChatConfirm'))) onDeleteChat();
          }}
        >
          <IconTrash size={18} />
        </button>
      </div>
    </header>
  );
}
