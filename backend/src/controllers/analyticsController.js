import { Campaign } from '../models/Campaign.js';
import { Recommendation } from '../models/Recommendation.js';
import { CampaignAsset } from '../models/CampaignAsset.js';
import { AuditLog } from '../models/AuditLog.js';
import { ASSET_STATUSES, CAMPAIGN_STATUSES } from '../config/constants.js';

export async function getOverviewAnalytics(req, res, next) {
  try {
    const [campaigns, assets, recommendations, recentAudits] = await Promise.all([
      Campaign.find().sort({ createdAt: -1 }),
      CampaignAsset.find(),
      Recommendation.find({ selected: true }),
      AuditLog.find().sort({ timestamp: -1 }).limit(8),
    ]);

    const totalCampaigns = campaigns.length;
    const activeCampaigns = campaigns.filter(
      (c) => c.status === CAMPAIGN_STATUSES.LAUNCHED
    ).length;

    const pendingApprovals = assets.filter(
      (a) => a.status === ASSET_STATUSES.PENDING_REVIEW || a.status === ASSET_STATUSES.DRAFT
    ).length;

    const complianceFailures = assets.filter((a) => !a.compliancePassed).length;
    const totalAllocatedBudget = campaigns.reduce((sum, c) => sum + (c.selectedBudget || 0), 0);
    const totalRegistrationGoal = campaigns.reduce((sum, c) => sum + (c.registrationGoal || 0), 0);
    const estimatedRegistrations = campaigns.reduce(
      (sum, c) => sum + (c.estimatedRegistrations || 0),
      0
    );

    const goalAchievementPercent =
      totalRegistrationGoal > 0
        ? Math.min(100, Math.round((estimatedRegistrations / totalRegistrationGoal) * 100))
        : 0;

    // Channel-wise budget distribution
    const channelTotalsMap = new Map();
    for (const rec of recommendations) {
      const existing = channelTotalsMap.get(rec.channelName) || {
        channel: rec.channelName,
        budget: 0,
        estimatedRegistrations: 0,
        campaigns: 0,
      };
      existing.budget += rec.isPaid ? rec.budget : 0;
      existing.estimatedRegistrations += rec.estimatedRegistrations;
      existing.campaigns += 1;
      channelTotalsMap.set(rec.channelName, existing);
    }

    const channelDistribution = Array.from(channelTotalsMap.values()).sort(
      (a, b) => b.budget - a.budget
    );

    // Campaign performance series for chart
    const campaignPerformance = campaigns.slice(0, 8).map((c) => ({
      name: c.title.length > 22 ? `${c.title.slice(0, 22)}...` : c.title,
      program: c.program,
      goal: c.registrationGoal,
      estimated: c.estimatedRegistrations,
      budget: c.selectedBudget,
      status: c.status,
    }));

    // Program distribution
    const programMap = new Map();
    for (const c of campaigns) {
      const existing = programMap.get(c.program) || {
        program: c.program,
        campaigns: 0,
        budget: 0,
        estimated: 0,
      };
      existing.campaigns += 1;
      existing.budget += c.selectedBudget || 0;
      existing.estimated += c.estimatedRegistrations || 0;
      programMap.set(c.program, existing);
    }

    res.json({
      success: true,
      simulatedNotice:
        'All campaign budgets, registrations, and launch states are simulated for planning and evaluation purposes.',
      data: {
        kpis: {
          totalCampaigns,
          activeCampaigns,
          pendingApprovals,
          complianceFailures,
          totalAllocatedBudget,
          totalRegistrationGoal,
          estimatedRegistrations,
          goalAchievementPercent,
        },
        channelDistribution,
        campaignPerformance,
        programBreakdown: Array.from(programMap.values()),
        recentCampaigns: campaigns.slice(0, 5),
        recentAudits,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getCampaignAnalytics(req, res, next) {
  try {
    const campaigns = await Campaign.find().sort({ createdAt: -1 });
    const recs = await Recommendation.find({ selected: true });
    const assets = await CampaignAsset.find();

    const rows = campaigns.map((c) => {
      const campRecs = recs.filter((r) => r.campaign.toString() === c._id.toString());
      const campAssets = assets.filter((a) => a.campaign.toString() === c._id.toString());
      const blendedCpr =
        c.estimatedRegistrations > 0
          ? Number((c.selectedBudget / c.estimatedRegistrations).toFixed(2))
          : 0;

      return {
        id: c._id,
        title: c.title,
        program: c.program,
        eventType: c.eventType,
        status: c.status,
        totalBudget: c.totalBudget,
        selectedBudget: c.selectedBudget,
        registrationGoal: c.registrationGoal,
        estimatedRegistrations: c.estimatedRegistrations,
        goalProgress:
          c.registrationGoal > 0
            ? Math.round((c.estimatedRegistrations / c.registrationGoal) * 100)
            : 0,
        blendedCpr,
        channelsCount: campRecs.length,
        assetsTotal: campAssets.length,
        assetsApproved: campAssets.filter((a) => a.status === ASSET_STATUSES.APPROVED).length,
        launchedAt: c.launchedAt,
      };
    });

    res.json({
      success: true,
      simulatedNotice: 'Simulated planning metrics — no live ad spend incurred.',
      data: rows,
    });
  } catch (err) {
    next(err);
  }
}
