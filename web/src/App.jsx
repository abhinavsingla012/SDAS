import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { Spinner } from './design/components/Spinner.jsx';
import { RequireAuth } from './auth/RequireAuth.jsx';
import { AppShell } from './layout/AppShell.jsx';
import { LandingPage } from './features/landing/LandingPage.jsx';
import { LoginPage } from './features/login/LoginPage.jsx';
import { AccountPage } from './features/account/AccountPage.jsx';
import { DashboardPage } from './features/dashboard/DashboardPage.jsx';
import { StudentsPage } from './features/students/StudentsPage.jsx';
import { InterventionsPage } from './features/interventions/InterventionsPage.jsx';
import { CounselorsPage } from './features/counselors/CounselorsPage.jsx';
import { AnalyticsPage } from './features/analytics/AnalyticsPage.jsx';
import { NotFoundPage } from './features/NotFoundPage.jsx';

const StudentDetailPage = lazy(() =>
  import('./features/students/StudentDetailPage.jsx').then((module) => ({ default: module.StudentDetailPage }))
);

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/account" element={<AccountPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/students" element={<StudentsPage />} />
          <Route
            path="/students/:id"
            element={
              <Suspense fallback={<Spinner label="Loading student" />}>
                <StudentDetailPage />
              </Suspense>
            }
          />
          <Route path="/interventions" element={<InterventionsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route element={<RequireAuth role="admin" />}>
            <Route path="/counselors" element={<CounselorsPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
