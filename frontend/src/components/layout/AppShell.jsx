import { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  Megaphone,
  FileEdit,
  CheckSquare,
  BarChart3,
  ShieldCheck,
  Users,
  Settings,
  LogOut,
  Bell,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, marketingOnly: true },
  { to: '/planner', label: 'Campaign Planner', icon: Sparkles, marketingOnly: true },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone, marketingOnly: true },
  { to: '/draft-studio', label: 'Draft Studio', icon: FileEdit, marketingOnly: true },
  { to: '/approvals', label: 'Approvals', icon: CheckSquare, marketingOnly: true },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, marketingOnly: true },
  { to: '/audit-logs', label: 'Audit Logs', icon: ShieldCheck, marketingOnly: true },
  { to: '/team', label: 'Team & Roles', icon: Users, marketingOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings, marketingOnly: false },
];

const PAGE_TITLES = {
  '/': { title: 'Overview Dashboard', subtitle: 'Connected University — Simulated Enrollment Intelligence' },
  '/planner': { title: 'Campaign Planner', subtitle: 'Build campaign briefs and tune channel recommendations' },
  '/campaigns': { title: 'Campaigns', subtitle: 'Manage active, planned, and launched admissions campaigns' },
  '/draft-studio': { title: 'Draft Studio', subtitle: 'Generate, edit, validate, and approve channel assets' },
  '/approvals': { title: 'Approvals', subtitle: 'Compliance verification and asset-level sign-off queue' },
  '/analytics': { title: 'Analytics', subtitle: 'Simulated budget efficiency and registration forecasts' },
  '/audit-logs': { title: 'Audit Logs', subtitle: 'Immutable record of governance and workflow events' },
  '/team': { title: 'Team & Roles', subtitle: 'Access controls and Connected University staff directory' },
  '/settings': { title: 'Settings', subtitle: 'Platform configuration, text generator, and compliance rules' },
  '/unauthorized': { title: 'Access Restricted', subtitle: 'Role-based permissions enforced at API and UI layers' },
};

export function AppShell({ children }) {
  const { user, logout, isMarketing } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.marketingOnly || isMarketing);

  const currentPath = location.pathname.startsWith('/campaigns/')
    ? '/campaigns'
    : location.pathname;
  const meta = PAGE_TITLES[currentPath] || {
    title: 'EDMO 360',
    subtitle: 'Agentic Admissions & Campaign Intelligence',
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white truncate">
                EDMO 360
              </div>
              <div className="text-[10px] font-medium text-indigo-300 truncate">
                Connected University
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white',
                  collapsed && !isMobile && 'justify-center px-2'
                )
              }
              title={collapsed && !isMobile ? item.label : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="border-t border-slate-800/80 p-3">
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-lg bg-slate-800/60 p-2.5',
            collapsed && !isMobile && 'justify-center p-2'
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold ring-1 ring-indigo-500/40">
            {user?.name?.[0]?.toUpperCase() || 'U'}
          </div>
          {(!collapsed || isMobile) && (
            <div className="flex-1 min-w-0">
              <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
              <p className="truncate text-[10px] text-slate-400 capitalize">
                {user?.role === 'marketing' ? 'Marketing Role' : 'Admissions Advisor'}
              </p>
            </div>
          )}
          {(!collapsed || isMobile) && (
            <button
              onClick={handleLogout}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block transition-all duration-200',
          collapsed ? 'lg:w-[72px]' : 'lg:w-64'
        )}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full shadow-2xl">
            <SidebarContent isMobile />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div
        className={cn(
          'flex flex-1 flex-col min-w-0 transition-all duration-200',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        )}
      >
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base sm:text-lg font-bold text-slate-900">
                {meta.title}
              </h1>
              <p className="hidden sm:block truncate text-xs text-slate-500">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              Simulation Mode
            </span>

            {/* Notifications popover */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-indigo-600" />
              </button>
              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-elevated">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-xs font-semibold text-slate-900">Notifications</span>
                      <span className="text-[10px] font-medium text-indigo-600">Simulated</span>
                    </div>
                    <div className="space-y-2 text-xs text-slate-600">
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="font-medium text-slate-800">Compliance Engine Active</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Google Ads limits, prohibited claims, and consent checks are enforced server-side.
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="font-medium text-slate-800">Offline Generator Ready</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          TemplateGenerator works with zero API keys; Google Gemini activates automatically when configured.
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2 border-l border-slate-200 pl-3">
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-900 leading-none">{user?.name}</p>
                <p className="mt-0.5 text-[10px] text-slate-500 capitalize">{user?.role}</p>
              </div>
              <button
                onClick={handleLogout}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
