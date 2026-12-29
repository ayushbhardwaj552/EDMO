import { useEffect, useState } from 'react';
import { ShieldCheck, Check, X } from 'lucide-react';
import { systemApi } from '../api/client';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Skeleton,
} from '../components/ui';
import { formatDateTime } from '../lib/utils';

const PERMISSIONS_MATRIX = [
  { capability: 'Access Campaign Planner & Brief Builder', marketing: true, advisor: false },
  { capability: 'Generate & Edit Channel Recommendations', marketing: true, advisor: false },
  { capability: 'Generate, Edit & Regenerate Draft Assets', marketing: true, advisor: false },
  { capability: 'Approve or Reject Campaign Assets', marketing: true, advisor: false },
  { capability: 'Simulate Campaign Launch', marketing: true, advisor: false },
  { capability: 'View Analytics & Immutable Audit Logs', marketing: true, advisor: false },
  { capability: 'View System Settings & Compliance Policy', marketing: true, advisor: true },
];

export function TeamRolesPage() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    systemApi
      .team()
      .then((res) => setMembers(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Connected University Staff Directory</CardTitle>
          <CardDescription>
            Active accounts authenticated via JWT and bcrypt password hashing
          </CardDescription>
        </CardHeader>
        {loading ? (
          <CardContent className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-5 py-3 font-semibold">Last Sign-In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{m.name}</div>
                      <div className="text-[11px] text-slate-400">{m.title}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{m.email}</td>
                    <td className="px-4 py-3.5 text-slate-600">{m.department}</td>
                    <td className="px-4 py-3.5">
                      <Badge variant={m.role === 'marketing' ? 'info' : 'neutral'}>
                        {m.role === 'marketing' ? 'Marketing' : 'Admissions Advisor'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {m.lastLoginAt ? formatDateTime(m.lastLoginAt) : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600" />
            <CardTitle>Role-Based Access Control (RBAC) Matrix</CardTitle>
          </div>
          <CardDescription>
            Permissions are enforced server-side on every Express API route
          </CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3 font-semibold">Capability</th>
                <th className="px-4 py-3 font-semibold text-center">Marketing</th>
                <th className="px-5 py-3 font-semibold text-center">Admissions Advisor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSIONS_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="px-5 py-3.5 font-medium text-slate-800">{row.capability}</td>
                  <td className="px-4 py-3.5 text-center">
                    {row.marketing ? (
                      <Check className="h-4 w-4 text-emerald-600 mx-auto" />
                    ) : (
                      <X className="h-4 w-4 text-rose-500 mx-auto" />
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-center">
                    {row.advisor ? (
                      <Check className="h-4 w-4 text-emerald-600 mx-auto" />
                    ) : (
                      <X className="h-4 w-4 text-rose-500 mx-auto" />
                    )}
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
