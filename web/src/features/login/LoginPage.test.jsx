import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import { AuthContext } from '../../auth/AuthContext.js';
import { LoginPage } from './LoginPage.jsx';

vi.mock('../../layout/ThemeToggle.jsx', () => ({ ThemeToggle: () => null }));

const render = (status) => renderToStaticMarkup(
  <AuthContext.Provider value={{ status, login: async () => {} }}>
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>
  </AuthContext.Provider>,
);

test('shows the sign-in form to anonymous visitors', () => {
  const html = render('anonymous');
  expect(html).toContain('<h1');
  expect(html).toContain('name="password"');
});

test('waits for a session check instead of flashing the form', () => {
  const html = render('loading');
  expect(html).toContain('Restoring your session');
  expect(html).not.toContain('name="password"');
});
