import { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, Search, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { auditApi } from '../api/client';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
  Select,
  Badge,
  Button,
  Skeleton,
  EmptyState,
} from '../components/ui';
import { formatDateTime, humanizeAction } from '../lib/utils';

const ACTION_OPTIONS = [
  'CAMPAIGN_CREATED',
  'BRIEF_UPDATED',
  'RECOMMENDATIONS_GENERATED',
  'RECOMMENDATIONS_UPDATED',
  'PLAN_APPROVED',
  'ASSETS_GENERATED',
  'ASSET_EDITED',
  'ASSET_REGENERATED',
  'ASSET_APPROVED',
  'ASSET_REJECTED',
  'COMPLIANCE_CHECKED',
  'CAMPAIGN_LAUNCHED',
  'USER_LOGIN',
];

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await auditApi.list({
        search: search || undefined,
        action,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: 15,
      });
      setLogs(res.data);
      setPagination(res.pagination);
    } finally {
      setLoading(false);
    }
  }, [search, action, startDate, endDate, page]);

  useEffect(() => {
    const t = setTimeout(loadLogs, 200);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-card">
        <Lock className="h-4 w-4 text-indigo-600 shrink-0" />
        <span>
          <strong className="text-slate-900">Immutable Ledger:</strong> Audit logs are generated
          strictly by the backend and cannot be modified or deleted through application APIs.
        </span>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search user email or action..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="pl-9"
            />
          </div>
          <Select
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
          >
            <option value="all">All Actions</option>
            {ACTION_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {humanizeAction(a)}
              </option>
            ))}
          </Select>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPage(1);
              setStartDate(e.target.value);
            }}
            aria-label="Start date"
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPage(1);
              setEndDate(e.target.value);
            }}
            aria-label="End date"
          />
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Audit Events ({pagination.total})</CardTitle>
            <CardDescription>Page {pagination.page} of {pagination.totalPages}</CardDescription>
          </div>
        </CardHeader>
        {loading ? (
          <CardContent className="space-y-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </CardContent>
        ) : logs.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={ShieldCheck}
              title="No audit logs found"
              description="Adjust your search or date filters to view governance events."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Campaign</th>
                  <th className="px-5 py-3 font-semibold">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 whitespace-nowrap text-slate-500">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {humanizeAction(log.action)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{log.userEmail}</td>
                    <td className="px-4 py-3">
                      <Badge variant={log.userRole === 'marketing' ? 'info' : 'neutral'}>
                        {log.userRole}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.campaignId?.title || '—'}
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                      {Object.keys(log.metadata || {}).length > 0
                        ? JSON.stringify(log.metadata)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs">
          <span className="text-slate-500">
            Showing page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
