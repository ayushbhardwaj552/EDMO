import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { OverviewPage } from './pages/OverviewPage';
import { CampaignPlannerPage } from './pages/CampaignPlannerPage';
import { CampaignsPage } from './pages/CampaignsPage';
import { DraftStudioPage } from './pages/DraftStudioPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { TeamRolesPage } from './pages/TeamRolesPage';
import { SettingsPage } from './pages/SettingsPage';

function MarketingRoute({ children }) {
  return (
    <ProtectedRoute allowedRoles={['marketing']}>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/"
              element={
                <MarketingRoute>
                  <OverviewPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/planner"
              element={
                <MarketingRoute>
                  <CampaignPlannerPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/campaigns"
              element={
                <MarketingRoute>
                  <CampaignsPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/draft-studio"
              element={
                <MarketingRoute>
                  <DraftStudioPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/approvals"
              element={
                <MarketingRoute>
                  <ApprovalsPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <MarketingRoute>
                  <AnalyticsPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/audit-logs"
              element={
                <MarketingRoute>
                  <AuditLogsPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/team"
              element={
                <MarketingRoute>
                  <TeamRolesPage />
                </MarketingRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <AppShell>
                    <SettingsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/unauthorized"
              element={
                <ProtectedRoute>
                  <AppShell>
                    <UnauthorizedPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
