import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
} from 'recharts';
import { Info } from 'lucide-react';
import { analyticsApi } from '../api/client';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Progress,
  Skeleton,
} from '../components/ui';
import { formatCurrency, formatNumber, statusBadgeVariant } from '../lib/utils';

export function AnalyticsPage() {
  const [overview, setOverview] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([analyticsApi.overview(), analyticsApi.campaigns()])
      .then(([ov, cp]) => {
        setOverview(ov.data);
        setRows(cp.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xs text-slate-700">
        <Info className="h-4 w-4 text-indigo-600 shrink-0" />
        <span>
          <strong>Simulated Analytics:</strong> All forecasts, budgets, and blended CPR figures are
          modeled projections for Connected University planning.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Registrations by Channel</CardTitle>
            <CardDescription>Estimated registration contribution across all active selections</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={overview?.channelDistribution || []}
                margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="channel" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar
                  dataKey="estimatedRegistrations"
                  name="Est. Registrations"
                  fill="#4f46e5"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Budget Allocation by Program</CardTitle>
            <CardDescription>Paid advertising spend vs. estimated registrations</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={overview?.programBreakdown || []}
                margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="program" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val, name) => (name === 'Budget ($)' ? formatCurrency(val) : val)} />
                <Line
                  type="monotone"
                  dataKey="budget"
                  name="Budget ($)"
                  stroke="#0f172a"
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="estimated"
                  name="Est. Regs"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Campaign Efficiency Breakdown</CardTitle>
          <CardDescription>Blended CPR, goal attainment, and asset readiness per campaign</CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3 font-semibold">Campaign</th>
                <th className="px-4 py-3 font-semibold">Program</th>
                <th className="px-4 py-3 font-semibold">Budget</th>
                <th className="px-4 py-3 font-semibold">Est. / Goal</th>
                <th className="px-4 py-3 font-semibold">Blended CPR</th>
                <th className="px-4 py-3 font-semibold">Assets</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-slate-900">{r.title}</td>
                  <td className="px-4 py-3.5 text-slate-600">{r.program}</td>
                  <td className="px-4 py-3.5 font-medium text-slate-900">
                    {formatCurrency(r.selectedBudget)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-indigo-700">
                      {formatNumber(r.estimatedRegistrations)} / {formatNumber(r.registrationGoal)}
                    </div>
                    <Progress value={r.goalProgress} className="mt-1 h-1 w-24" />
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">
                    {r.blendedCpr > 0 ? `$${r.blendedCpr}` : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {r.assetsApproved} / {r.assetsTotal}
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant={statusBadgeVariant(r.status)}>{r.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
