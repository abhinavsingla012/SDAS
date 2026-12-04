import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth/AuthContext.js';
import { Button } from '../design/components/Button.jsx';
import { Toaster } from '../design/components/Toaster.jsx';
import { cx } from '../design/cx.js';
import { NotificationBell } from '../features/notifications/NotificationBell.jsx';
import { useRealtime } from '../realtime/useRealtime.js';
import { Brand } from './Brand.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';
import styles from './AppShell.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/students', label: 'Students' },
  { to: '/interventions', label: 'Interventions' },
  { to: '/analytics', label: 'Analytics' },
  { to: '/counselors', label: 'Counselors', role: 'admin' },
];

export function AppShell() {
  const { user, logout } = useAuth();
  useRealtime(user.id);

  return (
    <div className={styles.shell}>
      <header className={cx(styles.header, 'tone-brand')}>
        <Brand to="/dashboard" />
        <nav className={styles.nav} aria-label="Main">
          {NAV_ITEMS.filter((item) => !item.role || item.role === user.role).map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => cx(styles.navLink, isActive && styles.active)}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.actions}>
          <NavLink to="/account" className={styles.user}>
            <span className={styles.userName}>{user.name}</span>
            <span className={styles.role}>{user.role}</span>
          </NavLink>
          <NotificationBell />
          <ThemeToggle />
          <Button variant="secondary" onClick={logout}>
            Sign out
          </Button>
        </div>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
