import { useState } from 'react';
import { ConnectionBanner } from '../components/ConnectionBanner';
import { ChatHeader } from '../components/chat/ChatHeader';
import { Composer } from '../components/chat/Composer';
import { GroupMembersPanel } from '../components/chat/GroupMembersPanel';
import { MessageThread } from '../components/chat/MessageThread';
import { NewChatModal } from '../components/chat/NewChatModal';
import { PeerProfileDialog } from '../components/chat/PeerProfileDialog';
import { ProfileDialog } from '../components/chat/ProfileDialog';
import { Sidebar } from '../components/chat/Sidebar';
import { CallHistoryPanel } from '../components/calls/CallHistoryPanel';
import { CallOverlay } from '../components/calls/CallOverlay';
import { IncomingCallModal } from '../components/calls/IncomingCallModal';
import { directPeer } from '../lib/format';
import type { CallKind, User, UUID } from '../lib/types';
import { useAuthStore } from '../store/auth';
import { useCallStore } from '../store/call';
import { useChatStore } from '../store/chat';
import { toast } from '../store/toast';
import { useT } from '../i18n';

export function ChatPage() {
  const myUserId = useAuthStore((state) => state.user?.id ?? null);
  const conversations = useChatStore((state) => state.conversations);
  const activeConversationId = useChatStore((state) => state.activeConversationId);
  const setActiveConversation = useChatStore((state) => state.setActiveConversation);
  const hideConversation = useChatStore((state) => state.hideConversation);
  const startCall = useCallStore((state) => state.startCall);
  const { t } = useT();

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [peerProfile, setPeerProfile] = useState<User | null>(null);

  if (!myUserId) return null;

  const activeView = conversations.find((view) => view.conversation.id === activeConversationId) ?? null;

  const handleCall = (kind: CallKind, peerId?: UUID): void => {
    if (!activeView) return;
    const peer = peerId
      ? activeView.members.find((member) => member.id === peerId) ?? null
      : directPeer(activeView, myUserId);
    if (!peer) {
      toast.error(t('chat.noPeer'));
      return;
    }
    const conversationId =
      activeView.conversation.kind === 'direct' ? activeView.conversation.id : undefined;
    void startCall(peer, kind, conversationId);
  };

  const openPeerProfile = (userId: UUID): void => {
    if (userId === myUserId) {
      setProfileOpen(true);
      return;
    }
    const member = activeView?.members.find((item) => item.id === userId)
      ?? conversations.flatMap((view) => view.members).find((item) => item.id === userId)
      ?? null;
    setPeerProfile(member ?? { id: userId } as User);
  };

  return (
    <div className="app">
      <ConnectionBanner />

      <div className="chat-shell" data-conversation-open={activeView ? 'true' : 'false'}>
        <Sidebar
          myUserId={myUserId}
          onSelectConversation={(conversationId) => {
            setActiveConversation(conversationId);
            setMembersOpen(false);
          }}
          onDeleteConversation={(conversationId) => void hideConversation(conversationId)}
          onOpenCallHistory={() => setHistoryOpen(true)}
          onOpenNewChat={() => setNewChatOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
        />

        <main className="chat-main">
          {activeView ? (
            <>
              <ChatHeader
                view={activeView}
                myUserId={myUserId}
                onBack={() => setActiveConversation(null)}
                onToggleMembers={() => setMembersOpen((open) => !open)}
                onCall={(kind) => handleCall(kind)}
                onOpenProfile={() => {
                  const peer = directPeer(activeView, myUserId);
                  if (peer) setPeerProfile(peer);
                }}
                onDeleteChat={() => void hideConversation(activeView.conversation.id)}
              />
              <MessageThread
                conversationId={activeView.conversation.id}
                members={activeView.members}
                myUserId={myUserId}
                onOpenAuthor={openPeerProfile}
              />
              <Composer conversationId={activeView.conversation.id} />
            </>
          ) : (
            <div className="chat-main__empty">
              <h2>{t('chat.pick')}</h2>
              <p className="muted">{t('chat.pickHint')}</p>
            </div>
          )}
        </main>
      </div>

      <NewChatModal open={newChatOpen} onClose={() => setNewChatOpen(false)} />
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
      <PeerProfileDialog
        userId={peerProfile?.id ?? null}
        fallback={peerProfile}
        onClose={() => setPeerProfile(null)}
        onMessage={() => setPeerProfile(null)}
        onCall={
          peerProfile
            ? (kind) => {
                const peerId = peerProfile.id;
                setPeerProfile(null);
                handleCall(kind, peerId);
              }
            : undefined
        }
      />
      <CallHistoryPanel open={historyOpen} onClose={() => setHistoryOpen(false)} />

      {activeView && membersOpen ? (
        <GroupMembersPanel
          view={activeView}
          myUserId={myUserId}
          onClose={() => setMembersOpen(false)}
          onOpenProfile={(userId) => {
            setMembersOpen(false);
            openPeerProfile(userId);
          }}
          onCall={(peerId, kind) => {
            setMembersOpen(false);
            handleCall(kind, peerId);
          }}
        />
      ) : null}

      <IncomingCallModal />
      <CallOverlay />
    </div>
  );
}
