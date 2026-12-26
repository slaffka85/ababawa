import { Avatar } from '../Avatar';
import { api, humanizeApiError } from '../../lib/api';
import type { ConversationView, UUID } from '../../lib/types';
import { useChatStore } from '../../store/chat';
import { toast } from '../../store/toast';
import { useT } from '../../i18n';
import { IconClose, IconPhone, IconVideo } from '../Icons';

interface GroupMembersPanelProps {
  view: ConversationView;
  myUserId: UUID;
  onClose: () => void;
  onCall: (peerId: UUID, kind: 'audio' | 'video') => void;
  onOpenProfile: (userId: UUID) => void;
}

/** Участники группы: владелец может удалять, участник — выйти. */
export function GroupMembersPanel({ view, myUserId, onClose, onCall, onOpenProfile }: GroupMembersPanelProps) {
  const conversationId = view.conversation.id;
  const isOwner = view.conversation.created_by === myUserId;
  const { t } = useT();

  const removeMember = async (userId: UUID): Promise<void> => {
    try {
      await api.conversations.removeMember(conversationId, userId);
      const chat = useChatStore.getState();
      if (userId === myUserId) {
        chat.removeConversation(conversationId);
        onClose();
        return;
      }
      await chat.refreshConversation(conversationId);
    } catch (error) {
      toast.error(t('chat.membersFailed'), humanizeApiError(error));
    }
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t('chat.members')}>
      <div className="modal__backdrop" onClick={onClose} />
      <div className="modal__panel modal__panel--narrow">
        <header className="modal__head">
          <h2 className="modal__title">{t('chat.members')}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            <IconClose size={18} />
          </button>
        </header>

        <div className="modal__body">
          {view.members.map((member) => (
            <div key={member.id} className="member-row">
              <button
                type="button"
                className="member-row__open"
                onClick={() => onOpenProfile(member.id)}
                aria-label={t('profile.viewPeer')}
              >
                <Avatar id={member.id} name={member.nickname} src={member.avatar_url} size={36} />
                <div className="member-row__text">
                  <span className="member-row__name">
                    {member.nickname}
                    {member.id === myUserId ? t('chat.thisIsYou') : ''}
                  </span>
                  <span className="member-row__email">{member.email}</span>
                </div>
              </button>
              {member.id !== myUserId ? (
                <>
                  <button
                    type="button"
                    className="icon-btn icon-btn--tiny"
                    title={t('call.audio')}
                    aria-label={t('call.audio')}
                    onClick={() => onCall(member.id, 'audio')}
                  >
                    <IconPhone size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--tiny"
                    title={t('call.video')}
                    aria-label={t('call.video')}
                    onClick={() => onCall(member.id, 'video')}
                  >
                    <IconVideo size={17} />
                  </button>
                </>
              ) : null}
              {isOwner || member.id === myUserId ? (
                <button
                  type="button"
                  className="btn btn--danger-ghost btn--tiny"
                  onClick={() => void removeMember(member.id)}
                >
                  {member.id === myUserId ? t('chat.leave') : t('chat.remove')}
                </button>
              ) : null}
            </div>
          ))}
        </div>

        <footer className="modal__foot">
          <p className="muted">{t('chat.groupCallHint')}</p>
        </footer>
      </div>
    </div>
  );
}
