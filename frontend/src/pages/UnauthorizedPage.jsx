import { ShieldAlert, Lock, LogOut, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Card, CardContent } from '../components/ui';

export function UnauthorizedPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <Card className="max-w-lg w-full border-rose-200/80">
        <CardContent className="p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your account (<span className="font-semibold text-slate-800">{user?.email}</span>) has
            the <span className="font-semibold capitalize text-rose-700">{user?.role}</span> role.
            Admissions Advisors cannot access the Campaign Planner, edit drafts, approve assets,
            or launch campaigns.
          </p>

          <div className="mt-5 rounded-xl bg-slate-50 border border-slate-200 p-4 text-left space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              Server-Side RBAC Enforcement
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              This restriction is enforced directly on the Express API via JWT verification and
              role authorization middleware. Requests to restricted endpoints return HTTP{' '}
              <code className="rounded bg-slate-200 px-1 py-0.5 font-mono text-[11px] text-slate-800">
                403 Forbidden
              </code>
              .
            </p>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button variant="secondary" onClick={() => navigate('/settings')}>
              <Settings className="h-4 w-4" />
              View Settings
            </Button>
            <Button variant="navy" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              Sign In with Marketing Account
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
