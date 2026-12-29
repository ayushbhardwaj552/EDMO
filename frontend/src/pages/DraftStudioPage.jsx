import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Sparkles,
  RefreshCw,
  Save,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  FileText,
  Rocket,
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
  Input,
  Textarea,
  Label,
  Select,
  Badge,
  Dialog,
  Skeleton,
  EmptyState,
} from '../components/ui';
import { statusBadgeVariant, cn } from '../lib/utils';

export function DraftStudioPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState(
    searchParams.get('campaignId') || ''
  );
  const [campaign, setCampaign] = useState(null);
  const [assets, setAssets] = useState([]);
  const [activeAssetId, setActiveAssetId] = useState('');
  const [draftContent, setDraftContent] = useState({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    campaignApi
      .list()
      .then((res) => {
        setCampaigns(res.data);
        if (!selectedCampaignId && res.data.length > 0) {
          const preferred =
            res.data.find((c) => c.planApproved) || res.data[0];
          setSelectedCampaignId(preferred._id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const loadAssets = useCallback(async (cid) => {
    if (!cid) return;
    setLoading(true);
    try {
      const [cRes, aRes] = await Promise.all([
        campaignApi.get(cid),
        campaignApi.listAssets(cid),
      ]);
      setCampaign(cRes.data.campaign);
      setAssets(aRes.data);
      if (aRes.data.length > 0) {
        const keep = aRes.data.find((a) => a._id === activeAssetId) || aRes.data[0];
        setActiveAssetId(keep._id);
        setDraftContent(keep.content || {});
      } else {
        setActiveAssetId('');
        setDraftContent({});
      }
    } catch (err) {
      toast.error('Failed to load assets', err.response?.data?.message || '');
    } finally {
      setLoading(false);
    }
  }, [activeAssetId, toast]);

  useEffect(() => {
    if (selectedCampaignId) {
      setSearchParams({ campaignId: selectedCampaignId }, { replace: true });
      loadAssets(selectedCampaignId);
    }
  }, [selectedCampaignId]);

  const activeAsset = assets.find((a) => a._id === activeAssetId);

  const selectAsset = (asset) => {
    setActiveAssetId(asset._id);
    setDraftContent(JSON.parse(JSON.stringify(asset.content || {})));
  };

  const handleGenerateAll = async () => {
    if (!selectedCampaignId) return;
    setGenerating(true);
    try {
      const res = await campaignApi.generateAssets(selectedCampaignId, 'auto');
      setAssets(res.data);
      if (res.data.length > 0) selectAsset(res.data[0]);
      toast.success('Assets generated', res.message);
      const cRes = await campaignApi.get(selectedCampaignId);
      setCampaign(cRes.data.campaign);
    } catch (err) {
      toast.error('Generation failed', err.response?.data?.message || '');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!activeAsset) return;
    setSaving(true);
    try {
      const res = await assetApi.update(activeAsset._id, {
        title: activeAsset.title,
        content: draftContent,
      });
      setAssets((prev) => prev.map((a) => (a._id === res.data._id ? res.data : a)));
      setDraftContent(res.data.content);
      toast.success('Asset saved', res.message);
    } catch (err) {
      toast.error('Save failed', err.response?.data?.message || '');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activeAsset) return;
    setActing(true);
    try {
      const res = await assetApi.regenerate(activeAsset._id, 'auto');
      setAssets((prev) => prev.map((a) => (a._id === res.data._id ? res.data : a)));
      setDraftContent(res.data.content);
      toast.success('Asset regenerated', res.message);
    } catch (err) {
      toast.error('Regeneration failed', err.response?.data?.message || '');
    } finally {
      setActing(false);
    }
  };

  const handleApprove = async () => {
    if (!activeAsset) return;
    setActing(true);
    try {
      // Persist any unsaved edits first so approval always evaluates what is on screen
      const isDirty =
        JSON.stringify(draftContent) !== JSON.stringify(activeAsset.content || {});
      if (isDirty) {
        const saveRes = await assetApi.update(activeAsset._id, {
          title: activeAsset.title,
          content: draftContent,
        });
        setAssets((prev) => prev.map((a) => (a._id === saveRes.data._id ? saveRes.data : a)));
        setDraftContent(saveRes.data.content);
      }

      const res = await assetApi.approve(activeAsset._id);
      setAssets((prev) => prev.map((a) => (a._id === res.data._id ? res.data : a)));
      toast.success('Asset approved', `${activeAsset.title} passed compliance and is approved.`);
      const cRes = await campaignApi.get(selectedCampaignId);
      setCampaign(cRes.data.campaign);
    } catch (err) {
      const updated = err.response?.data?.data;
      if (updated) {
        setAssets((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
      }
      toast.error(
        'Compliance check failed',
        err.response?.data?.message || 'Fix compliance errors before approving.'
      );
    } finally {
      setActing(false);
    }
  };

  const handleReject = async () => {
    if (!activeAsset || rejectReason.trim().length < 3) {
      toast.error('Reason required', 'Enter a short rejection reason (min 3 chars).');
      return;
    }
    setActing(true);
    try {
      const res = await assetApi.reject(activeAsset._id, rejectReason.trim());
      setAssets((prev) => prev.map((a) => (a._id === res.data._id ? res.data : a)));
      setRejectModalOpen(false);
      setRejectReason('');
      toast.info('Asset rejected', 'Feedback recorded in the audit log.');
    } catch (err) {
      toast.error('Rejection failed', err.response?.data?.message || '');
    } finally {
      setActing(false);
    }
  };

  const updateField = (key, value) => {
    setDraftContent((prev) => ({ ...prev, [key]: value }));
  };

  const isLaunched = campaign?.status === 'Launched';

  return (
    <div className="space-y-6">
      {/* Top Selector Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <span className="text-xs font-semibold text-slate-600 shrink-0">Campaign:</span>
          <Select
            value={selectedCampaignId}
            onChange={(e) => setSelectedCampaignId(e.target.value)}
            className="max-w-md"
          >
            {campaigns.map((c) => (
              <option key={c._id} value={c._id}>
                {c.title} — {c.status}
              </option>
            ))}
          </Select>
          {campaign && <Badge variant={statusBadgeVariant(campaign.status)}>{campaign.status}</Badge>}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleGenerateAll}
            loading={generating}
            disabled={!campaign?.planApproved || isLaunched}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {assets.length > 0 ? 'Regenerate All' : 'Generate Assets'}
          </Button>
          {campaign?.status === 'Ready to Launch' && (
            <Link to="/campaigns">
              <Button variant="success" size="sm">
                <Rocket className="h-3.5 w-3.5" />
                Go to Launch
              </Button>
            </Link>
          )}
        </div>
      </div>

      {!campaign?.planApproved && !loading && campaign && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              The campaign plan for <strong>{campaign.title}</strong> must be approved before
              generating or approving draft assets.
            </span>
          </div>
          <Link to="/planner">
            <Button size="sm" variant="secondary">
              Open Planner
            </Button>
          </Link>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="h-96 lg:col-span-4" />
          <Skeleton className="h-96 lg:col-span-8" />
        </div>
      ) : assets.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No assets generated yet"
          description={
            campaign?.planApproved
              ? 'Click "Generate Assets" to create channel copy, a landing page, and a compliant registration form.'
              : 'Approve the campaign plan first to unlock AI/template asset generation.'
          }
          action={
            campaign?.planApproved && (
              <Button onClick={handleGenerateAll} loading={generating}>
                <Sparkles className="h-4 w-4" />
                Generate All Channel Assets
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Asset List Sidebar */}
          <Card className="lg:col-span-4 h-fit">
            <CardHeader>
              <CardTitle>Generated Assets ({assets.length})</CardTitle>
              <CardDescription>Select an asset to inspect, edit, or approve</CardDescription>
            </CardHeader>
            <div className="divide-y divide-slate-100">
              {assets.map((asset) => {
                const isSelected = asset._id === activeAssetId;
                return (
                  <button
                    key={asset._id}
                    type="button"
                    onClick={() => selectAsset(asset)}
                    className={cn(
                      'w-full px-4 py-3.5 text-left transition-colors hover:bg-slate-50',
                      isSelected && 'bg-indigo-50/70 border-l-4 border-l-indigo-600'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 leading-snug">
                        {asset.title}
                      </span>
                      <Badge variant={statusBadgeVariant(asset.status)}>{asset.status}</Badge>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500">
                      <span>v{asset.version}</span>
                      <span className="capitalize">{asset.generatorProvider}</span>
                      {!asset.compliancePassed ? (
                        <span className="font-semibold text-rose-600 inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          {asset.complianceIssues?.length || 1} error(s)
                        </span>
                      ) : (
                        <span className="text-emerald-600 inline-flex items-center gap-1">
                          <ShieldCheck className="h-3 w-3" />
                          Compliant
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Asset Editor Panel */}
          <Card className="lg:col-span-8">
            {activeAsset && (
              <>
                <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle>{activeAsset.title}</CardTitle>
                      <Badge variant={statusBadgeVariant(activeAsset.status)}>
                        {activeAsset.status}
                      </Badge>
                    </div>
                    <CardDescription>
                      Type: {activeAsset.assetType.replace(/_/g, ' ')} · Version v
                      {activeAsset.version} · Generator: {activeAsset.generatorProvider}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleRegenerate}
                      loading={acting}
                      disabled={isLaunched}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Regenerate
                    </Button>
                    <Button
                      variant="navy"
                      size="sm"
                      onClick={handleSave}
                      loading={saving}
                      disabled={isLaunched}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Draft
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5">
                  {/* Compliance Issues Alert */}
                  {activeAsset.complianceIssues?.length > 0 && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                        <AlertTriangle className="h-4 w-4" />
                        Compliance Validation Errors ({activeAsset.complianceIssues.length})
                      </div>
                      <ul className="list-disc pl-5 space-y-1 text-xs text-rose-700">
                        {activeAsset.complianceIssues.map((issue, i) => (
                          <li key={i}>
                            <span className="font-semibold">[{issue.field}]</span> {issue.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeAsset.status === 'Rejected' && activeAsset.rejectionReason && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      <strong>Rejection Reason:</strong> {activeAsset.rejectionReason}
                    </div>
                  )}

                  {/* Dynamic Form Fields by Asset Type */}
                  {activeAsset.assetType === 'google_search_ad' && (
                    <div className="space-y-4">
                      <div>
                        <div className="flex justify-between">
                          <Label required>Headline (strict 30-char max)</Label>
                          <span
                            className={cn(
                              'text-[11px] font-semibold',
                              (draftContent.headline || '').length > 30
                                ? 'text-rose-600'
                                : 'text-slate-500'
                            )}
                          >
                            {(draftContent.headline || '').length}/30
                          </span>
                        </div>
                        <Input
                          value={draftContent.headline || ''}
                          onChange={(e) => updateField('headline', e.target.value)}
                          error={(draftContent.headline || '').length > 30}
                          disabled={isLaunched}
                        />
                      </div>
                      <div>
                        <div className="flex justify-between">
                          <Label required>Description (strict 90-char max)</Label>
                          <span
                            className={cn(
                              'text-[11px] font-semibold',
                              (draftContent.description || '').length > 90
                                ? 'text-rose-600'
                                : 'text-slate-500'
                            )}
                          >
                            {(draftContent.description || '').length}/90
                          </span>
                        </div>
                        <Textarea
                          rows={2}
                          value={draftContent.description || ''}
                          onChange={(e) => updateField('description', e.target.value)}
                          error={(draftContent.description || '').length > 90}
                          disabled={isLaunched}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label required>Display URL</Label>
                          <Input
                            value={draftContent.displayUrl || ''}
                            onChange={(e) => updateField('displayUrl', e.target.value)}
                            disabled={isLaunched}
                          />
                        </div>
                        <div>
                          <Label required>Final URL</Label>
                          <Input
                            value={draftContent.finalUrl || ''}
                            onChange={(e) => updateField('finalUrl', e.target.value)}
                            disabled={isLaunched}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeAsset.assetType === 'registration_form' && (
                    <div className="space-y-4">
                      <div>
                        <Label required>Form Title</Label>
                        <Input
                          value={draftContent.formTitle || ''}
                          onChange={(e) => updateField('formTitle', e.target.value)}
                          disabled={isLaunched}
                        />
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-800">
                            Email Marketing Consent (Required for Compliance)
                          </span>
                          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(draftContent.hasEmailConsent)}
                              disabled={isLaunched}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setDraftContent((prev) => {
                                  const existingFields = Array.isArray(prev.fields)
                                    ? prev.fields
                                    : [];
                                  const withoutConsent = existingFields.filter(
                                    (f) => f.name !== 'emailConsent'
                                  );
                                  const nextFields = checked
                                    ? [
                                        ...withoutConsent,
                                        {
                                          name: 'emailConsent',
                                          label: 'Email Marketing Consent',
                                          type: 'checkbox',
                                          required: true,
                                        },
                                      ]
                                    : withoutConsent;
                                  return {
                                    ...prev,
                                    hasEmailConsent: checked,
                                    fields: nextFields,
                                  };
                                });
                              }}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            Included
                          </label>
                        </div>
                        <Textarea
                          rows={2}
                          value={draftContent.emailConsentText || ''}
                          onChange={(e) => updateField('emailConsentText', e.target.value)}
                          disabled={isLaunched}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Form Fields Preview</Label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {(draftContent.fields || []).map((f) => (
                            <div
                              key={f.name}
                              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                            >
                              <span className="font-medium text-slate-800">{f.label}</span>
                              <Badge variant={f.required ? 'info' : 'neutral'}>
                                {f.type} {f.required ? '· required' : ''}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeAsset.assetType !== 'google_search_ad' &&
                    activeAsset.assetType !== 'registration_form' && (
                      <div className="space-y-4">
                        {Object.entries(draftContent).map(([key, value]) => {
                          if (Array.isArray(value)) {
                            return (
                              <div key={key}>
                                <Label className="capitalize">{key.replace(/([A-Z])/g, ' $1')}</Label>
                                <Textarea
                                  rows={4}
                                  value={value.join('\n')}
                                  onChange={(e) =>
                                    updateField(
                                      key,
                                      e.target.value.split('\n').filter((l) => l.trim().length > 0)
                                    )
                                  }
                                  disabled={isLaunched}
                                />
                              </div>
                            );
                          }
                          const isLong =
                            String(value || '').length > 75 ||
                            ['body', 'primaryText', 'introductoryText', 'caption', 'programDetails'].includes(
                              key
                            );
                          return (
                            <div key={key}>
                              <Label className="capitalize">{key.replace(/([A-Z])/g, ' $1')}</Label>
                              {isLong ? (
                                <Textarea
                                  rows={key === 'body' ? 7 : 3}
                                  value={value || ''}
                                  onChange={(e) => updateField(key, e.target.value)}
                                  disabled={isLaunched}
                                />
                              ) : (
                                <Input
                                  value={value || ''}
                                  onChange={(e) => updateField(key, e.target.value)}
                                  disabled={isLaunched}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                  {/* Approval Actions */}
                  {!isLaunched && (
                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-[11px] text-slate-500">
                        Note: Saving edits or regenerating resets an approved asset back to Pending Review.
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setRejectModalOpen(true)}
                          disabled={acting}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                        <Button
                          variant="success"
                          size="sm"
                          onClick={handleApprove}
                          loading={acting}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Asset
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </>
            )}
          </Card>
        </div>
      )}

      {/* Reject Dialog */}
      <Dialog
        open={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Reject Asset"
        description="Provide feedback explaining why this asset requires revision."
      >
        <div className="space-y-4">
          <Textarea
            rows={3}
            placeholder="e.g., Tone needs adjustment or headline exceeds platform clarity standards..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleReject} loading={acting}>
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
