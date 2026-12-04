import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
  markAllNotificationsRead,
  markNotificationRead,
  notificationKeys,
  notificationsQuery,
} from '../../api/notifications.js';
import { cx } from '../../design/cx.js';
import { formatRelative } from '../../lib/formatDate.js';
import styles from './NotificationBell.module.css';

export function NotificationBell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const panel = useRef(null);
  const { data } = useQuery(notificationsQuery());

  const refresh = () => queryClient.invalidateQueries({ queryKey: notificationKeys.all });
  const markOne = useMutation({ mutationFn: markNotificationRead, onSettled: refresh });
  const markAll = useMutation({ mutationFn: markAllNotificationsRead, onSettled: refresh });

  const notes = data?.data ?? [];
  const unread = data?.unreadCount ?? 0;

  function open(note) {
    if (!note.isRead) markOne.mutate(note._id);
    if (note.data?.studentId) {
      panel.current.hidePopover();
      navigate(`/students/${note.data.studentId}`);
    }
  }

  return (
    <>
      <button
        type="button"
        popoverTarget="notifications"
        className={styles.bell}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && <span className={styles.badge}>{unread > 9 ? '9+' : unread}</span>}
      </button>

      <div id="notifications" popover="auto" ref={panel} className={cx(styles.panel, 'tone-page')}>
        <header className={styles.header}>
          <h2 className={styles.heading}>Notifications</h2>
          {unread > 0 && (
            <button type="button" className={styles.markAll} onClick={() => markAll.mutate()} disabled={markAll.isPending}>
              Mark all read
            </button>
          )}
        </header>
        {notes.length === 0 ? (
          <p className={styles.empty}>No notifications yet.</p>
        ) : (
          <ul className={styles.list}>
            {notes.map((note) => (
              <li key={note._id}>
                <button
                  type="button"
                  className={cx(styles.item, !note.isRead && styles.unread, note.type === 'RISK_ALERT' && styles.alert)}
                  onClick={() => open(note)}
                >
                  <span className={styles.title}>{note.title}</span>
                  <span className={styles.message}>{note.message}</span>
                  <time className={styles.time} dateTime={note.createdAt}>
                    {formatRelative(note.createdAt)}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
