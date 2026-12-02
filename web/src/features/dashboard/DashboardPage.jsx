import { useAuth } from '../../auth/AuthContext.js';

export function DashboardPage() {
  const { user } = useAuth();
  return (
    <section>
      <h1>Dashboard</h1>
      <p>Signed in as {user.name}.</p>
    </section>
  );
}
