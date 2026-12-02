import { Route, Routes } from 'react-router';
import { RequireAuth } from './auth/RequireAuth.jsx';
import { AppShell } from './layout/AppShell.jsx';
import { LandingPage } from './features/landing/LandingPage.jsx';
import { LoginPage } from './features/login/LoginPage.jsx';
import { DashboardPage } from './features/dashboard/DashboardPage.jsx';
import { StudentsPage } from './features/students/StudentsPage.jsx';
import { NotFoundPage } from './features/NotFoundPage.jsx';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/students" element={<StudentsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
