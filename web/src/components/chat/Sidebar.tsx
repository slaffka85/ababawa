import { useState } from 'react';
import { Avatar } from '../Avatar';
import type { UUID } from '../../lib/types';
import { logoutSession } from '../../app/session';
import { useAuthStore } from '../../store/auth';
import { useUserSearch } from '../../hooks/useUserSearch';
import { WsIndicator } from '../ConnectionBanner';
import { IconClose, IconHistory, IconLogout, IconPlus, IconSearch } from '../Icons';
import { SettingsButton } from '../SettingsDialog';
import { useT } from '../../i18n';
import { ConversationList } from './ConversationList';
import { UserSearchResults } from './UserSearchResults';

interface SidebarProps {
  myUserId: UUID;
  onSelectConversation: (conversationId: UUID) => void;
  onDeleteConversation: (conversationId: UUID) => void;
  onOpenCallHistory: () => void;
  onOpenNewChat: () => void;
  onOpenProfile: () => void;
}

export function Sidebar({
  myUserId,
  onSelectConversation,
  onDeleteConversation,
  onOpenCallHistory,
  onOpenNewChat,
  onOpenProfile,
}: SidebarProps) {
  const user = useAuthStore((state) => state.user);
  const { t } = useT();
  const [query, setQuery] = useState('');
  const { results, loading, error } = useUserSearch(query);
  const searching = query.trim().length > 0;

  return (
    <aside className="sidebar">
      <header className="sidebar__profile">
        <button type="button" className="sidebar__profile-open" title={t('profile.open')} onClick={onOpenProfile}>
          <Avatar id={myUserId} name={user?.nickname ?? t('common.me')} src={user?.avatar_url} size={38} />
          <span className="sidebar__profile-text">
            <span className="sidebar__name">{user?.nickname ?? ''}</span>
            <WsIndicator />
          </span>
        </button>
        <SettingsButton />
        <button
          type="button"
          className="icon-btn"
          title={t('chat.logout')}
          aria-label={t('chat.logout')}
          onClick={() => void logoutSession()}
        >
          <IconLogout size={18} />
        </button>
      </header>

      <div className="sidebar__search">
        <span className="sidebar__search-icon">
          <IconSearch size={17} />
        </span>
        <input
          className="sidebar__search-input"
          type="search"
          value={query}
          placeholder={t('chat.searchUsers')}
          aria-label={t('chat.searchUsers')}
          onChange={(event) => setQuery(event.target.value)}
        />
        {searching ? (
          <button type="button" className="icon-btn icon-btn--tiny" aria-label={t('chat.clear')} onClick={() => setQuery('')}>
            <IconClose size={15} />
          </button>
        ) : null}
        <button
          type="button"
          className="icon-btn icon-btn--accent"
          title={t('chat.newChat')}
          aria-label={t('chat.newChat')}
          onClick={onOpenNewChat}
        >
          <IconPlus size={18} />
        </button>
      </div>

      <div className="sidebar__body">
        {searching ? (
          <UserSearchResults
            results={results}
            loading={loading}
            error={error}
            onOpened={() => setQuery('')}
          />
        ) : (
          <ConversationList myUserId={myUserId} onSelect={onSelectConversation} onDelete={onDeleteConversation} />
        )}
      </div>

      <footer className="sidebar__footer">
        <button type="button" className="btn btn--ghost btn--block" onClick={onOpenCallHistory}>
          <IconHistory size={17} />
          {t('chat.callHistory')}
        </button>
      </footer>
    </aside>
  );
}
