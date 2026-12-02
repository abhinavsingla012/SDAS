import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main style={{ padding: 'var(--space-7) var(--space-5)', textAlign: 'center' }}>
      <h1>Page not found</h1>
      <p>
        <Link to="/">Back to the start</Link>
      </p>
    </main>
  );
}
