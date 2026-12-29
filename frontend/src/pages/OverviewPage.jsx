import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Megaphone,
  Rocket,
  Clock,
  DollarSign,
  Users,
  Target,
  ArrowRight,
  Info,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { analyticsApi } from '../api/client';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Button,
  Progress,
  Skeleton,
  EmptyState,
} from '../components/ui';
import {
  formatCurrency,
  formatNumber,
  formatDateTime,
  statusBadgeVariant,
  humanizeAction,
} from '../lib/utils';

const CHART_COLORS = ['#4f46e5', '#0f172a', '#6366f1', '#3b82f6', '#0ea5e9', '#94a3b8'];

export function OverviewPage() {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    analyticsApi
      .overview()
      .then((res) => {
        setData(res.data);
        setNotice(res.simulatedNotice);
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Unable to load overview analytics.');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={Info}
        title="Could not load dashboard metrics"
        description={error}
        action={
          <Button onClick={() => window.location.reload()}>Retry</Button>
        }
      />
    );
  }

  const { kpis, channelDistribution, campaignPerformance, recentCampaigns, recentAudits } = data;

  const kpiCards = [
    {
      label: 'Total Campaigns',
      value: formatNumber(kpis.totalCampaigns),
      icon: Megaphone,
      tone: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: 'Active (Launched)',
      value: formatNumber(kpis.activeCampaigns),
      icon: Rocket,
      tone: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Pending Approvals',
      value: formatNumber(kpis.pendingApprovals),
      icon: Clock,
      tone: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Allocated Budget',
      value: formatCurrency(kpis.totalAllocatedBudget),
      icon: DollarSign,
      tone: 'text-slate-800 bg-slate-100',
    },
    {
      label: 'Est. Registrations',
      value: formatNumber(kpis.estimatedRegistrations),
      icon: Users,
      tone: 'text-blue-600 bg-blue-50',
    },
    {
      label: 'Goal Achievement',
      value: `${kpis.goalAchievementPercent}%`,
      icon: Target,
      tone: 'text-indigo-700 bg-indigo-50',
      progress: kpis.goalAchievementPercent,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Simulation Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50 via-white to-slate-50 px-4 py-3">
        <div className="flex items-start sm:items-center gap-2.5 text-xs text-slate-700">
          <Info className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong className="font-semibold text-slate-900">Simulated Metrics:</strong>{' '}
            {notice ||
              'All budgets, registrations, and launch states are simulated for planning and evaluation. No real ads are purchased.'}
          </span>
        </div>
        <Link to="/planner" className="shrink-0">
          <Button size="sm">
            <Sparkles className="h-3.5 w-3.5" />
            New Campaign
          </Button>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="hover:border-slate-300 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500">{item.label}</span>
                  <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${item.tone}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
                  {item.value}
                </div>
                {item.progress !== undefined && (
                  <div className="mt-2">
                    <Progress value={item.progress} className="h-1.5" />
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Campaign Performance Forecast</CardTitle>
              <CardDescription>
                Estimated registrations vs. target goal across active &amp; planned campaigns (Simulated)
              </CardDescription>
            </div>
            <Link to="/analytics" className="text-xs font-medium text-indigo-600 hover:underline">
              Full Analytics
            </Link>
          </CardHeader>
          <CardContent className="h-72">
            {campaignPerformance.length === 0 ? (
              <EmptyState
                title="No campaigns yet"
                description="Create your first campaign brief to see registration forecasts."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={campaignPerformance} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="goal" name="Goal" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="estimated" name="Estimated Regs" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Channel Budget Mix</CardTitle>
            <CardDescription>Paid advertising spend allocation by channel</CardDescription>
          </CardHeader>
          <CardContent>
            {channelDistribution.filter((c) => c.budget > 0).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No paid budget allocated yet.
              </div>
            ) : (
              <>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={channelDistribution.filter((c) => c.budget > 0)}
                        dataKey="budget"
                        nameKey="channel"
                        innerRadius={48}
                        outerRadius={72}
                        paddingAngle={3}
                      >
                        {channelDistribution
                          .filter((c) => c.budget > 0)
                          .map((entry, idx) => (
                            <Cell key={entry.channel} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                      </Pie>
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 space-y-2">
                  {channelDistribution.map((ch, idx) => (
                    <div key={ch.channel} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        <span className="truncate text-slate-700 font-medium">{ch.channel}</span>
                      </div>
                      <span className="text-slate-900 font-semibold">
                        {ch.budget > 0 ? formatCurrency(ch.budget) : 'Organic ($0)'}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recent Campaigns + Recent Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Campaign Activity</CardTitle>
              <CardDescription>Latest briefs, plans, and simulated launches</CardDescription>
            </div>
            <Link to="/campaigns" className="text-xs font-medium text-indigo-600 hover:underline flex items-center gap-1">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Campaign</th>
                  <th className="px-4 py-3 font-semibold">Program</th>
                  <th className="px-4 py-3 font-semibold">Budget</th>
                  <th className="px-4 py-3 font-semibold">Est. Regs</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                      No campaigns created yet.
                    </td>
                  </tr>
                ) : (
                  recentCampaigns.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        <Link to={`/campaigns?selected=${c._id}`} className="hover:text-indigo-600">
                          {c.title}
                        </Link>
                        <div className="text-[11px] font-normal text-slate-400">{c.eventType}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{c.program}</td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">
                        {formatCurrency(c.selectedBudget)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {formatNumber(c.estimatedRegistrations)}{' '}
                        <span className="text-slate-400">/ {formatNumber(c.registrationGoal)}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant={statusBadgeVariant(c.status)}>{c.status}</Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Audit Events</CardTitle>
              <CardDescription>Immutable governance trail</CardDescription>
            </div>
            <Link to="/audit-logs" className="text-xs font-medium text-indigo-600 hover:underline">
              Explore
            </Link>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {recentAudits.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No audit entries yet.</p>
            ) : (
              recentAudits.map((log) => (
                <div key={log._id} className="flex items-start gap-2.5 text-xs">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-800 truncate">
                      {humanizeAction(log.action)}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {log.userEmail} · {formatDateTime(log.timestamp)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
