import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Share2,
  Briefcase,
  Search,
  Repeat,
  Megaphone,
  Mail,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Save,
} from 'lucide-react';
import { campaignApi } from '../api/client';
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
  Select,
  Label,
  Badge,
  Progress,
} from '../components/ui';
import {
  EVENT_TYPES,
  PROGRAMS,
  TIME_ZONES,
  formatCurrency,
  formatNumber,
  cn,
} from '../lib/utils';

const CHANNEL_ICONS = {
  meta_ads: Share2,
  linkedin_ads: Briefcase,
  google_search_ads: Search,
  retargeting: Repeat,
  organic_social: Megaphone,
  email_marketing: Mail,
};

function calcEstRegs(rec) {
  if (!rec.isPaid) return Number(rec.estimatedBaseRegistrations) || 0;
  const cpr = Number(rec.cpr);
  const budget = Number(rec.budget);
  if (!Number.isFinite(cpr) || cpr <= 0 || !Number.isFinite(budget) || budget <= 0) return 0;
  return Math.round(budget / cpr);
}

export function CampaignPlannerPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState(1); // 1 = Brief Builder, 2 = Channel Recommendations
  const [creating, setCreating] = useState(false);
  const [savingRecs, setSavingRecs] = useState(false);
  const [approving, setApproving] = useState(false);
  const [campaign, setCampaign] = useState(null);
  const [recommendations, setRecommendations] = useState([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      title: '',
      eventType: 'Webinar',
      program: 'Online MBA',
      eventDate: '2027-05-12',
      eventTime: '6:00 PM',
      timeZone: 'America/New_York',
      targetAudience:
        'Mid-career professionals seeking flexible graduate education and career advancement',
      registrationGoal: 180,
      totalBudget: 5000,
      notes: '',
    },
  });

  useEffect(() => {
    const cid = searchParams.get('campaignId');
    if (!cid) return;
    campaignApi
      .get(cid)
      .then((res) => {
        const c = res.data.campaign;
        const b = res.data.brief || {};
        setCampaign(c);
        setRecommendations(res.data.recommendations || []);
        reset({
          title: c.title,
          eventType: c.eventType,
          program: c.program,
          eventDate: b.eventDate ? new Date(b.eventDate).toISOString().slice(0, 10) : '',
          eventTime: b.eventTime || '',
          timeZone: b.timeZone || 'America/New_York',
          targetAudience: b.targetAudience || '',
          registrationGoal: c.registrationGoal,
          totalBudget: c.totalBudget,
          notes: b.notes || '',
        });
        setStep(2);
      })
      .catch(() => {
        toast.error('Failed to load campaign', 'Could not fetch the requested campaign.');
      });
  }, [searchParams, reset, toast]);

  const onCreateBrief = async (values) => {
    setCreating(true);
    try {
      const payload = {
        ...values,
        registrationGoal: Number(values.registrationGoal),
        totalBudget: Number(values.totalBudget),
      };
      if (campaign?._id) {
        const res = await campaignApi.update(campaign._id, payload);
        setCampaign(res.data.campaign);
        setStep(2);
        toast.success('Brief updated', res.message);
      } else {
        const res = await campaignApi.create(payload);
        setCampaign(res.data.campaign);
        setRecommendations(res.data.recommendations);
        setStep(2);
        toast.success(
          'Brief saved & recommendations ready',
          `Generated ${res.data.recommendations.length} channel options.`
        );
      }
    } catch (err) {
      const apiErrors = err.response?.data?.errors;
      const msg = apiErrors?.length
        ? apiErrors.map((e) => e.message).join(' ')
        : err.response?.data?.message || 'Failed to save campaign brief.';
      toast.error('Validation error', msg);
    } finally {
      setCreating(false);
    }
  };

  const totals = useMemo(() => {
    const available = Number(campaign?.totalBudget) || 0;
    const goal = Number(campaign?.registrationGoal) || 0;

    let selectedBudget = 0;
    let estimatedRegs = 0;
    let selectedCount = 0;

    for (const r of recommendations) {
      if (r.selected) {
        selectedCount += 1;
        if (r.isPaid) selectedBudget += Math.max(0, Number(r.budget) || 0);
        estimatedRegs += calcEstRegs(r);
      }
    }

    const remainingBudget = available - selectedBudget;
    const overBudget = selectedBudget > available;
    const goalPercent = goal > 0 ? Math.round((estimatedRegs / goal) * 100) : 0;

    return {
      available,
      goal,
      selectedBudget,
      remainingBudget,
      overBudget,
      estimatedRegs,
      goalPercent,
      selectedCount,
    };
  }, [campaign, recommendations]);

  const toggleChannel = (channelKey) => {
    setRecommendations((prev) =>
      prev.map((r) => (r.channelKey === channelKey ? { ...r, selected: !r.selected } : r))
    );
  };

  const updateChannelBudget = (channelKey, rawVal) => {
    const parsed = rawVal === '' ? 0 : Math.max(0, Number(rawVal) || 0);
    setRecommendations((prev) =>
      prev.map((r) => {
        if (r.channelKey !== channelKey) return r;
        const nextBudget = r.isPaid ? parsed : 0;
        const nextRegs = calcEstRegs({ ...r, budget: nextBudget });
        const share =
          totals.available > 0 ? Number(((nextBudget / totals.available) * 100).toFixed(1)) : 0;
        return {
          ...r,
          budget: nextBudget,
          estimatedRegistrations: nextRegs,
          budgetSharePercent: share,
        };
      })
    );
  };

  const savePlanChanges = async () => {
    if (totals.overBudget) {
      toast.error(
        'Budget exceeded',
        `Selected budget (${formatCurrency(totals.selectedBudget)}) exceeds available (${formatCurrency(totals.available)}).`
      );
      return false;
    }
    setSavingRecs(true);
    try {
      const payload = recommendations.map((r) => ({
        channelKey: r.channelKey,
        selected: r.selected,
        budget: Number(r.budget) || 0,
        cpr: Number(r.cpr) || 0,
      }));
      const res = await campaignApi.updateRecs(campaign._id, payload);
      setCampaign(res.data.campaign);
      setRecommendations(res.data.recommendations);
      toast.success('Plan saved', 'Channel budgets and forecasts updated in MongoDB.');
      return true;
    } catch (err) {
      toast.error(
        'Unable to save plan',
        err.response?.data?.message || 'Please check your budget allocations.'
      );
      return false;
    } finally {
      setSavingRecs(false);
    }
  };

  const handleApprovePlan = async () => {
    if (totals.selectedCount === 0) {
      toast.error('Select channels', 'Please select at least one channel before approving.');
      return;
    }
    if (totals.overBudget) {
      toast.error('Budget exceeded', 'Reduce paid budgets to fit within the available budget.');
      return;
    }
    setApproving(true);
    try {
      // Save latest selections first
      const saved = await savePlanChanges();
      if (!saved) {
        setApproving(false);
        return;
      }
      await campaignApi.approvePlan(campaign._id);
      toast.success(
        'Campaign plan approved',
        'Opening Draft Studio so you can generate channel assets.'
      );
      navigate(`/draft-studio?campaignId=${campaign._id}`);
    } catch (err) {
      toast.error(
        'Approval failed',
        err.response?.data?.message || 'Unable to approve campaign plan.'
      );
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Stepper */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setStep(1)}
          className={cn(
            'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition',
            step === 1
              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          )}
        >
          <span
            className={cn(
              'flex h-5 w-5 items-center justify-center rounded-full text-[11px]',
              step === 1 ? 'bg-indigo-600 text-white' : 'bg-emerald-100 text-emerald-700'
            )}
          >
            {step > 1 ? '✓' : '1'}
          </span>
          Campaign Brief Builder
        </button>
        <div className="h-px flex-1 max-w-[60px] bg-slate-200" />
        <button
          type="button"
          disabled={!campaign}
          onClick={() => campaign && setStep(2)}
          className={cn(
            'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50',
            step === 2
              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-white text-slate-600'
          )}
        >
          <span
            className={cn(
              'flex h-5 w-5 items-center justify-center rounded-full text-[11px]',
              step === 2 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'
            )}
          >
            2
          </span>
          Channel Recommendations &amp; Budget Plan
        </button>
      </div>

      {/* Step 1: Brief Builder Form */}
      {step === 1 && (
        <form onSubmit={handleSubmit(onCreateBrief)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Event &amp; Program Details</CardTitle>
              <CardDescription>
                Define the core admissions event and academic program for Connected University
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="md:col-span-2 lg:col-span-3">
                <Label htmlFor="title" required>
                  Campaign Title
                </Label>
                <Input
                  id="title"
                  placeholder="e.g., Summer Online MBA Executive Webinar"
                  error={Boolean(errors.title)}
                  {...register('title', {
                    required: 'Campaign title is required.',
                    minLength: { value: 3, message: 'At least 3 characters required.' },
                  })}
                />
                {errors.title && (
                  <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="eventType" required>
                  Event Type
                </Label>
                <Select id="eventType" {...register('eventType', { required: true })}>
                  {EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="program" required>
                  Academic Program
                </Label>
                <Select id="program" {...register('program', { required: true })}>
                  {PROGRAMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="eventDate" required>
                  Event Date
                </Label>
                <Input
                  id="eventDate"
                  type="date"
                  error={Boolean(errors.eventDate)}
                  {...register('eventDate', { required: 'Event date is required.' })}
                />
                {errors.eventDate && (
                  <p className="mt-1 text-xs text-rose-600">{errors.eventDate.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="eventTime" required>
                  Event Time
                </Label>
                <Input
                  id="eventTime"
                  placeholder="e.g., 6:00 PM"
                  error={Boolean(errors.eventTime)}
                  {...register('eventTime', { required: 'Event time is required.' })}
                />
                {errors.eventTime && (
                  <p className="mt-1 text-xs text-rose-600">{errors.eventTime.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="timeZone" required>
                  Time Zone
                </Label>
                <Select id="timeZone" {...register('timeZone', { required: true })}>
                  {TIME_ZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Audience, Goals &amp; Paid Advertising Budget</CardTitle>
              <CardDescription>
                Used by the recommendation engine to model CPR and estimated registrations
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <Label htmlFor="targetAudience" required>
                  Target Audience
                </Label>
                <Textarea
                  id="targetAudience"
                  rows={3}
                  placeholder="Describe prospective learners, career stage, motivations, and location..."
                  error={Boolean(errors.targetAudience)}
                  {...register('targetAudience', {
                    required: 'Target audience is required.',
                    minLength: { value: 5, message: 'Provide at least 5 characters.' },
                  })}
                />
                {errors.targetAudience && (
                  <p className="mt-1 text-xs text-rose-600">{errors.targetAudience.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="registrationGoal" required>
                  Registration Goal
                </Label>
                <Input
                  id="registrationGoal"
                  type="number"
                  min={1}
                  error={Boolean(errors.registrationGoal)}
                  {...register('registrationGoal', {
                    required: 'Registration goal is required.',
                    min: { value: 1, message: 'Must be a positive number.' },
                  })}
                />
                {errors.registrationGoal && (
                  <p className="mt-1 text-xs text-rose-600">{errors.registrationGoal.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="totalBudget" required>
                  Total Paid Advertising Budget (USD)
                </Label>
                <Input
                  id="totalBudget"
                  type="number"
                  min={1}
                  step="50"
                  error={Boolean(errors.totalBudget)}
                  {...register('totalBudget', {
                    required: 'Total paid budget is required.',
                    min: { value: 1, message: 'Budget must be positive.' },
                  })}
                />
                {errors.totalBudget && (
                  <p className="mt-1 text-xs text-rose-600">{errors.totalBudget.message}</p>
                )}
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="notes">Optional Strategy Notes</Label>
                <Textarea
                  id="notes"
                  rows={2}
                  placeholder="Key messaging priorities, faculty speakers, or deadline reminders..."
                  {...register('notes')}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" size="lg" loading={creating}>
              <Sparkles className="h-4 w-4" />
              Save Brief &amp; Generate Recommendations
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      )}

      {/* Step 2: Recommendation Engine */}
      {step === 2 && campaign && (
        <div className="space-y-6">
          {/* Summary Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Selected Paid Budget</div>
                <div
                  className={cn(
                    'mt-1 text-2xl font-bold',
                    totals.overBudget ? 'text-rose-600' : 'text-slate-900'
                  )}
                >
                  {formatCurrency(totals.selectedBudget)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  of {formatCurrency(totals.available)} available
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Remaining Budget</div>
                <div
                  className={cn(
                    'mt-1 text-2xl font-bold',
                    totals.remainingBudget < 0 ? 'text-rose-600' : 'text-emerald-700'
                  )}
                >
                  {formatCurrency(totals.remainingBudget)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {totals.overBudget ? 'Reduce paid budgets to continue' : 'Available to allocate'}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Estimated Registrations</div>
                <div className="mt-1 text-2xl font-bold text-indigo-700">
                  {formatNumber(totals.estimatedRegs)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  vs. goal of {formatNumber(totals.goal)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Goal Progress</span>
                  <span className="font-semibold text-slate-900">{totals.goalPercent}%</span>
                </div>
                <Progress
                  value={totals.goalPercent}
                  className="mt-3 h-2.5"
                  barClassName={totals.goalPercent >= 100 ? 'bg-emerald-600' : 'bg-indigo-600'}
                />
                <div className="mt-2 text-[11px] text-slate-500">
                  {totals.selectedCount} channels selected
                </div>
              </CardContent>
            </Card>
          </div>

          {totals.overBudget && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Selected paid budget exceeds the campaign budget by{' '}
                <strong>{formatCurrency(totals.selectedBudget - totals.available)}</strong>. Lower
                one or more channel budgets before saving or approving the plan.
              </span>
            </div>
          )}

          {/* Channel Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recommendations.map((rec) => {
              const Icon = CHANNEL_ICONS[rec.channelKey] || Megaphone;
              const estRegs = calcEstRegs(rec);
              const share =
                totals.available > 0
                  ? Number((((rec.isPaid ? rec.budget : 0) / totals.available) * 100).toFixed(1))
                  : 0;

              return (
                <Card
                  key={rec.channelKey}
                  className={cn(
                    'transition-all',
                    rec.selected
                      ? 'border-indigo-300 ring-1 ring-indigo-100'
                      : 'opacity-75 bg-slate-50/60'
                  )}
                >
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={cn(
                            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                            rec.selected
                              ? 'bg-indigo-50 text-indigo-600'
                              : 'bg-slate-200 text-slate-500'
                          )}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-slate-900">{rec.channelName}</h4>
                            <Badge variant={rec.isPaid ? 'info' : 'success'}>
                              {rec.isPaid ? 'Paid' : 'Organic ($0)'}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] font-medium text-indigo-700">
                            {rec.objective}
                          </p>
                        </div>
                      </div>

                      <input
                        type="checkbox"
                        checked={rec.selected}
                        onChange={() => toggleChannel(rec.channelKey)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        aria-label={`Select ${rec.channelName}`}
                      />
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-600">
                      <p>
                        <strong className="text-slate-800">Audience:</strong> {rec.targetAudience}
                      </p>
                      <p>
                        <strong className="text-slate-800">Why:</strong> {rec.reason}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 border border-slate-200/70">
                      <div>
                        <span className="block text-[10px] font-medium uppercase text-slate-400">
                          Budget ($)
                        </span>
                        {rec.isPaid ? (
                          <Input
                            type="number"
                            min={0}
                            step={50}
                            disabled={!rec.selected}
                            value={rec.budget}
                            onChange={(e) => updateChannelBudget(rec.channelKey, e.target.value)}
                            className="mt-1 h-8 px-2 text-xs font-semibold"
                          />
                        ) : (
                          <div className="mt-2 text-sm font-bold text-emerald-700">$0</div>
                        )}
                      </div>
                      <div>
                        <span className="block text-[10px] font-medium uppercase text-slate-400">
                          CPR
                        </span>
                        <div className="mt-2 text-sm font-bold text-slate-900">
                          {rec.isPaid ? formatCurrency(rec.cpr) : 'N/A'}
                        </div>
                      </div>
                      <div>
                        <span className="block text-[10px] font-medium uppercase text-slate-400">
                          Est. Regs
                        </span>
                        <div className="mt-2 text-sm font-bold text-indigo-700">
                          {formatNumber(estRegs)}
                        </div>
                      </div>
                    </div>

                    {rec.isPaid && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span>Share of total budget</span>
                          <span className="font-semibold text-slate-700">{share}%</span>
                        </div>
                        <Progress value={share} className="h-1.5" />
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="text-xs text-slate-600">
              Campaign: <strong className="text-slate-900">{campaign.title}</strong> ({campaign.program})
            </div>
            <div className="flex items-center gap-2.5">
              <Button variant="secondary" onClick={savePlanChanges} loading={savingRecs}>
                <Save className="h-4 w-4" />
                Save Changes
              </Button>
              <Button
                variant="primary"
                onClick={handleApprovePlan}
                loading={approving}
                disabled={totals.overBudget || totals.selectedCount === 0}
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve Plan &amp; Generate Drafts
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
