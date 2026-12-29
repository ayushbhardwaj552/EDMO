import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  ShieldCheck,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { campaignApi, assetApi } from '../api/client';
import { useToast } from '../context/ToastContext';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  Select,
  Dialog,
  Textarea,
  Skeleton,
  EmptyState,
} from '../components/ui';
import { statusBadgeVariant } from '../lib/utils';

export function ApprovalsPage() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actingId, setActingId] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const cRes = await campaignApi.list();
      const assetsArrays = await Promise.all(
        cRes.data.map(async (c) => {
          const aRes = await campaignApi.listAssets(c._id);
          return aRes.data.map((a) => ({
            ...a,
            campaignTitle: c.title,
            campaignProgram: c.program,
            campaignStatus: c.status,
            planApproved: c.planApproved,
          }));
        })
      );
      setRows(assetsArrays.flat());
    } catch (err) {
      toast.error('Failed to load approvals', err.response?.data?.message || '');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const summary = {
    total: rows.length,
    approved: rows.filter((a) => a.status === 'Approved').length,
    pending: rows.filter((a) => a.status === 'Pending Review' || a.status === 'Draft').length,
    rejected: rows.filter((a) => a.status === 'Rejected').length,
    complianceFailures: rows.filter((a) => !a.compliancePassed).length,
  };

  const filtered = rows.filter((r) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'compliance_fail') return !r.compliancePassed;
    return r.status === statusFilter;
  });

  const handleApprove = async (asset) => {
    setActingId(asset._id);
    try {
      await assetApi.approve(asset._id);
      toast.success('Asset approved', asset.title);
      loadAll();
    } catch (err) {
      toast.error(
        'Cannot approve asset',
        err.response?.data?.message || 'Compliance checks failed.'
      );
    } finally {
      setActingId('');
    }
  };

  const handleReject = async () => {
    if (!rejectTarget || rejectReason.trim().length < 3) {
      toast.error('Reason required', 'Enter at least 3 characters.');
      return;
    }
    setActingId(rejectTarget._id);
    try {
      await assetApi.reject(rejectTarget._id, rejectReason.trim());
      toast.info('Asset rejected', rejectTarget.title);
      setRejectTarget(null);
      setRejectReason('');
      loadAll();
    } catch (err) {
      toast.error('Reject failed', err.response?.data?.message || '');
    } finally {
      setActingId('');
    }
  };

  const statCards = [
    { label: 'Total Assets', value: summary.total, icon: Layers, tone: 'bg-slate-100 text-slate-700' },
    { label: 'Approved', value: summary.approved, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Pending Review', value: summary.pending, icon: Clock, tone: 'bg-amber-50 text-amber-700' },
    { label: 'Rejected', value: summary.rejected, icon: XCircle, tone: 'bg-rose-50 text-rose-700' },
    { label: 'Compliance Failures', value: summary.complianceFailures, icon: AlertTriangle, tone: 'bg-rose-100 text-rose-800' },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500">{s.label}</span>
                  <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${s.tone}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">{s.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Filter & Queue */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle>Asset Approval Queue</CardTitle>
            <CardDescription>
              Every asset must pass server-side compliance checks before approval
            </CardDescription>
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-52"
          >
            <option value="all">All Assets</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="compliance_fail">Compliance Failures</option>
          </Select>
        </CardHeader>

        {loading ? (
          <CardContent className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </CardContent>
        ) : filtered.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={ShieldCheck}
              title="No assets match this filter"
              description="Generate assets inside Draft Studio to populate the approval queue."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Asset</th>
                  <th className="px-4 py-3 font-semibold">Campaign</th>
                  <th className="px-4 py-3 font-semibold">Compliance</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((asset) => {
                  const locked = asset.campaignStatus === 'Launched';
                  return (
                    <tr key={asset._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{asset.title}</div>
                        <div className="text-[11px] text-slate-400">
                          v{asset.version} · {asset.assetType.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-700 font-medium">{asset.campaignTitle}</div>
                        <div className="text-[11px] text-slate-400">{asset.campaignProgram}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        {asset.compliancePassed ? (
                          <Badge variant="success">
                            <ShieldCheck className="h-3 w-3" /> Passed
                          </Badge>
                        ) : (
                          <Badge variant="danger">
                            <AlertTriangle className="h-3 w-3" />{' '}
                            {asset.complianceIssues?.length || 1} Issue(s)
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={statusBadgeVariant(asset.status)}>{asset.status}</Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link to={`/draft-studio?campaignId=${asset.campaign}`}>
                            <Button variant="ghost" size="sm" title="Open in Draft Studio">
                              <ExternalLink className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                          </Link>
                          {!locked && asset.status !== 'Approved' && (
                            <Button
                              variant="success"
                              size="sm"
                              loading={actingId === asset._id}
                              onClick={() => handleApprove(asset)}
                            >
                              Approve
                            </Button>
                          )}
                          {!locked && asset.status !== 'Rejected' && (
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={actingId === asset._id}
                              onClick={() => setRejectTarget(asset)}
                            >
                              Reject
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Asset"
        description={rejectTarget?.title}
      >
        <div className="space-y-4">
          <Textarea
            rows={3}
            placeholder="Explain what needs revision..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleReject} loading={Boolean(actingId)}>
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
