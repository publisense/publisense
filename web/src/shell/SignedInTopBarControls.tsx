import { NavLink } from 'react-router';
import { useDmUnread, useMessagesEnabled, useUnreadCount } from '../api';
import { cx } from '../lib/cx';
import type { Viewer } from '../lib/viewer';
import { Icon } from '../ui';
import { UserMenu } from './UserMenu';

/** Signed-in TopBar controls: Messages badge, Notifications bell, and UserMenu. */
export function SignedInTopBarControls({ viewer }: { viewer: Viewer }) {
  const unread = useUnreadCount(viewer.id).data ?? 0;
  const messages = useMessagesEnabled(viewer.id);
  const dmUnread = useDmUnread(viewer.id);

  return (
    <>
      {messages ? <MessagesLink count={dmUnread} /> : null}
      <NotificationBell count={unread} />
      <span className="max-sm:hidden">
        <UserMenu viewer={viewer} placement="topbar" />
      </span>
    </>
  );
}

/** The top-bar bell: visible at every width. */
function NotificationBell({ count }: { count: number }) {
  return (
    <NavLink
      to="/notifications"
      aria-label={count > 0 ? `Notifications, ${count} new` : 'Notifications'}
      title="Notifications"
      className={({ isActive }) =>
        cx(
          'relative grid size-8 place-items-center rounded-md no-underline transition-colors duration-120 hover:bg-subtle hover:text-ink',
          isActive ? 'text-brand' : 'text-ink-secondary',
        )
      }
    >
      <Icon name="bell" size={18} strokeWidth={1.75} />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-0 right-0 min-w-4 rounded-pill bg-brand px-1 text-center font-mono text-xs leading-4 font-semibold text-on-brand tabular-nums ring-2 ring-card"
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </NavLink>
  );
}

function MessagesLink({ count }: { count: number }) {
  return (
    <NavLink
      to="/messages"
      aria-label={count > 0 ? `Messages, ${count} unread` : 'Messages'}
      title="Messages"
      className={({ isActive }) =>
        cx(
          'relative grid size-8 place-items-center rounded-md no-underline transition-colors duration-120 hover:bg-subtle hover:text-ink',
          isActive ? 'text-brand' : 'text-ink-secondary',
        )
      }
    >
      <Icon name="mail" size={18} strokeWidth={1.75} />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-0 right-0 min-w-4 rounded-pill bg-brand px-1 text-center font-mono text-xs leading-4 font-semibold text-on-brand tabular-nums ring-2 ring-card"
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </NavLink>
  );
}
