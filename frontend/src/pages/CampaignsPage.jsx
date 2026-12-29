import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Rocket,
  FileEdit,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Megaphone,
} from 'lucide-react';
import { campaignApi } from '../api/client';
import { useToast } from '../context/ToastContext';
import {
  Card,
  CardContent,
  Button,
  Input,
  Select,
  Badge,
  Progress,
  Dialog,
  Skeleton,
  EmptyState,
} from '../components/ui';
import {
  PROGRAMS,
  formatCurrency,
  formatNumber,
  formatDate,
  statusBadgeVariant,
} from '../lib/utils';

export function CampaignsPage() {
  const toast = useToast();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [programFilter, setProgramFilter] = useState('all');

  const [launchTarget, setLaunchTarget] = useState(null);
  const [launching, setLaunching] = useState(false);
  const [launchedSuccess, setLaunchedSuccess] = useState(null);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await campaignApi.list({
        search: search || undefined,
        status: statusFilter,
        program: programFilter,
      });
      setCampaigns(res.data);
    } catch (err) {
      toast.error('Failed to load campaigns', err.response?.data?.message || '');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, programFilter, toast]);

  useEffect(() => {
    const t = setTimeout(loadCampaigns, 200);
    return () => clearTimeout(t);
  }, [loadCampaigns]);

  const handleDelete = async (c) => {
    if (!window.confirm(`Delete "${c.title}"? This action cannot be undone.`)) return;
    try {
      await campaignApi.remove(c._id);
      toast.success('Campaign deleted', `"${c.title}" was removed.`);
      loadCampaigns();
    } catch (err) {
      toast.error('Cannot delete campaign', err.response?.data?.message || '');
    }
  };

  const handleLaunch = async () => {
    if (!launchTarget) return;
    setLaunching(true);
    try {
      const res = await campaignApi.launch(launchTarget._id);
      setLaunchedSuccess(res.data);
      setLaunchTarget(null);
      toast.success(
        'Campaign launched (Simulation)',
        'All selected channels marked Simulated Active and logged to Audit Logs.'
      );
      loadCampaigns();
    } catch (err) {
      toast.error(
        'Launch blocked',
        err.response?.data?.message || 'Ensure all assets are approved and compliant.'
      );
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search campaigns..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value)}
            className="sm:w-44"
          >
            <option value="all">All Programs</option>
            {PROGRAMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-44"
          >
            <option value="all">All Statuses</option>
            <option value="Plan Ready">Plan Ready</option>
            <option value="Plan Approved">Plan Approved</option>
            <option value="Assets Generated">Assets Generated</option>
            <option value="In Review">In Review</option>
            <option value="Ready to Launch">Ready to Launch</option>
            <option value="Launched">Launched</option>
          </Select>
        </div>

        <Link to="/planner">
          <Button>
            <Plus className="h-4 w-4" />
            Create Campaign
          </Button>
        </Link>
      </div>

      {/* Campaign Launch Success Banner */}
      {launchedSuccess && (
        <Card className="border-emerald-200 bg-emerald-50/60">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-emerald-900">
                    Simulated Launch Confirmed: {launchedSuccess.campaign.title}
                  </h4>
                  <p className="mt-0.5 text-xs text-emerald-800">
                    No real advertisements were purchased. Launched channels:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {launchedSuccess.launchedChannels.map((ch) => (
                      <Badge key={ch.channelKey} variant="success">
                        {ch.channelName} ({formatCurrency(ch.budget)})
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setLaunchedSuccess(null)}>
                Dismiss
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No campaigns match your filters"
          description="Create a new admissions campaign brief to begin planning channels and generating assets."
          action={
            <Link to="/planner">
              <Button>
                <Plus className="h-4 w-4" />
                New Campaign Brief
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {campaigns.map((c) => {
            const summary = c.assetSummary || {};
            const allApproved = summary.total > 0 && summary.approved === summary.total && summary.complianceFailures === 0;
            const goalPct =
              c.registrationGoal > 0
                ? Math.min(100, Math.round((c.estimatedRegistrations / c.registrationGoal) * 100))
                : 0;

            return (
              <Card key={c._id} className="hover:border-slate-300 transition-colors">
                <CardContent className="p-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                        <Badge variant={statusBadgeVariant(c.status)}>{c.status}</Badge>
                        {c.isSimulated && (
                          <Badge variant="neutral">Simulated</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-xs text-slate-500 flex-wrap">
                        <span className="font-medium text-indigo-700">{c.program}</span>
                        <span>{c.eventType}</span>
                        {c.brief?.eventDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDate(c.brief.eventDate)}
                          </span>
                        )}
                        {c.launchedAt && (
                          <span className="text-emerald-700 font-medium">
                            Launched {formatDate(c.launchedAt)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <Link to={`/draft-studio?campaignId=${c._id}`}>
                        <Button variant="secondary" size="sm">
                          <FileEdit className="h-3.5 w-3.5" />
                          Draft Studio
                        </Button>
                      </Link>
                      {c.status !== 'Launched' && (
                        <Button
                          variant={allApproved ? 'success' : 'navy'}
                          size="sm"
                          disabled={!c.planApproved || !allApproved}
                          onClick={() => setLaunchTarget(c)}
                          title={
                            !c.planApproved
                              ? 'Approve campaign plan first'
                              : !allApproved
                              ? 'Approve all compliant assets first'
                              : 'Launch simulated campaign'
                          }
                        >
                          <Rocket className="h-3.5 w-3.5" />
                          Launch
                        </Button>
                      )}
                      {c.status !== 'Launched' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(c)}
                          title="Delete campaign"
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400">Paid Budget</span>
                      <div className="mt-0.5 font-bold text-slate-900">
                        {formatCurrency(c.selectedBudget)}{' '}
                        <span className="font-normal text-slate-400">
                          / {formatCurrency(c.totalBudget)}
                        </span>
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Est. Registrations</span>
                      <div className="mt-0.5 font-bold text-indigo-700">
                        {formatNumber(c.estimatedRegistrations)}{' '}
                        <span className="font-normal text-slate-400">
                          / {formatNumber(c.registrationGoal)}
                        </span>
                      </div>
                      <Progress value={goalPct} className="mt-1.5 h-1" />
                    </div>
                    <div>
                      <span className="text-slate-400">Assets Approved</span>
                      <div className="mt-0.5 font-bold text-slate-900">
                        {summary.approved || 0} / {summary.total || 0}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Compliance</span>
                      <div className="mt-0.5">
                        {summary.complianceFailures > 0 ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {summary.complianceFailures} issue(s)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Clean
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Launch Confirmation Modal */}
      <Dialog
        open={Boolean(launchTarget)}
        onClose={() => !launching && setLaunchTarget(null)}
        title="Confirm Simulated Campaign Launch"
        description="Review the final summary before launching. No real advertising spend will occur."
      >
        {launchTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Campaign</span>
                <span className="font-semibold text-slate-900">{launchTarget.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Program</span>
                <span className="font-semibold text-slate-900">{launchTarget.program}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Selected Channels</span>
                <span className="font-semibold text-slate-900">
                  {launchTarget.selectedChannels?.length || 0} channels
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Paid Budget</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(launchTarget.selectedBudget)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Expected Registrations</span>
                <span className="font-bold text-indigo-700">
                  {formatNumber(launchTarget.estimatedRegistrations)}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              This is a simulated launch for evaluation purposes. It records launch timestamps,
              locks the campaign, and writes an immutable audit log entry.
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button
                variant="secondary"
                onClick={() => setLaunchTarget(null)}
                disabled={launching}
              >
                Cancel
              </Button>
              <Button variant="success" onClick={handleLaunch} loading={launching}>
                <Rocket className="h-4 w-4" />
                Confirm &amp; Launch Campaign
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
