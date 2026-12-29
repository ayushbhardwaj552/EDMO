import mongoose from 'mongoose';
import { Campaign } from '../models/Campaign.js';
import { CampaignBrief } from '../models/CampaignBrief.js';
import { Recommendation } from '../models/Recommendation.js';
import { CampaignAsset } from '../models/CampaignAsset.js';
import { AppError } from '../middleware/errorHandler.js';
import { AUDIT_ACTIONS, CAMPAIGN_STATUSES } from '../config/constants.js';
import {
  generateChannelRecommendations,
  calculateEstimatedRegistrations,
} from '../services/recommendationEngine.js';
import { GeminiGenerator } from '../services/textGenerator/GeminiGenerator.js';
import { logAudit } from '../services/auditService.js';
import { supportsTransactions } from '../config/db.js';

export async function createCampaign(req, res, next) {
  const canUseTxn = await supportsTransactions();
  const session = canUseTxn ? await mongoose.startSession() : null;

  try {
    if (session) session.startTransaction();

    const data = req.body;
    const opts = session ? { session } : {};

    const [campaign] = await Campaign.create(
      [
        {
          title: data.title,
          eventType: data.eventType,
          program: data.program,
          status: CAMPAIGN_STATUSES.PLAN_READY,
          totalBudget: data.totalBudget,
          registrationGoal: data.registrationGoal,
          createdBy: req.user._id,
          isSimulated: true,
        },
      ],
      opts
    );

    const [brief] = await CampaignBrief.create(
      [
        {
          campaign: campaign._id,
          eventType: data.eventType,
          program: data.program,
          title: data.title,
          eventDate: new Date(data.eventDate),
          eventTime: data.eventTime,
          timeZone: data.timeZone,
          targetAudience: data.targetAudience,
          registrationGoal: data.registrationGoal,
          totalBudget: data.totalBudget,
          notes: data.notes || '',
        },
      ],
      opts
    );

    // Automatically generate initial channel recommendations (Gemini-enriched when available)
    const recInputs = generateChannelRecommendations(brief);
    const gemini = new GeminiGenerator();
    const recEnrich = gemini.isConfigured()
      ? await gemini.enrichRecommendations(brief, recInputs)
      : { enriched: null, provider: 'template', fallbackUsed: true, fallbackReason: 'missing_api_key' };

    const mergedRecInputs = recInputs.map((r) => {
      const ai = recEnrich.enriched?.[r.channelKey];
      if (!ai || typeof ai !== 'object') return r;
      return {
        ...r,
        reason: typeof ai.reason === 'string' && ai.reason.trim() ? ai.reason.trim() : r.reason,
        targetAudience:
          typeof ai.targetAudience === 'string' && ai.targetAudience.trim()
            ? ai.targetAudience.trim()
            : r.targetAudience,
      };
    });

    const recommendations = await Recommendation.insertMany(
      mergedRecInputs.map((r) => ({ ...r, campaign: campaign._id })),
      opts
    );

    const selectedRecs = recommendations.filter((r) => r.selected);
    const selectedBudget = selectedRecs.reduce((sum, r) => sum + (r.isPaid ? r.budget : 0), 0);
    const estimatedRegistrations = selectedRecs.reduce(
      (sum, r) => sum + r.estimatedRegistrations,
      0
    );

    campaign.brief = brief._id;
    campaign.selectedBudget = selectedBudget;
    campaign.estimatedRegistrations = estimatedRegistrations;
    campaign.selectedChannels = selectedRecs.map((r) => r.channelKey);
    await campaign.save(opts);

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.CAMPAIGN_CREATED,
      campaignId: campaign._id,
      metadata: {
        title: campaign.title,
        program: campaign.program,
        eventType: campaign.eventType,
        totalBudget: campaign.totalBudget,
        registrationGoal: campaign.registrationGoal,
      },
      session,
    });

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.RECOMMENDATIONS_GENERATED,
      campaignId: campaign._id,
      metadata: {
        count: recommendations.length,
        provider: recEnrich.provider,
        fallbackUsed: Boolean(recEnrich.fallbackUsed),
      },
      session,
    });

    if (session) await session.commitTransaction();

    res.status(201).json({
      success: true,
      message: 'Campaign brief created and recommendations generated.',
      recommendationProvider: recEnrich.provider,
      fallbackUsed: Boolean(recEnrich.fallbackUsed),
      data: {
        campaign,
        brief,
        recommendations,
      },
    });
  } catch (err) {
    if (session) await session.abortTransaction();
    next(err);
  } finally {
    if (session) session.endSession();
  }
}

export async function listCampaigns(req, res, next) {
  try {
    const { status, program, search } = req.query;
    const filter = {};
    if (status && status !== 'all') filter.status = status;
    if (program && program !== 'all') filter.program = program;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { program: { $regex: search, $options: 'i' } },
        { eventType: { $regex: search, $options: 'i' } },
      ];
    }

    const campaigns = await Campaign.find(filter)
      .populate('brief')
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 });

    // Attach asset summary counts per campaign
    const campaignIds = campaigns.map((c) => c._id);
    const assetCounts = await CampaignAsset.aggregate([
      { $match: { campaign: { $in: campaignIds } } },
      {
        $group: {
          _id: '$campaign',
          total: { $sum: 1 },
          approved: {
            $sum: { $cond: [{ $eq: ['$status', 'Approved'] }, 1, 0] },
          },
          pending: {
            $sum: { $cond: [{ $eq: ['$status', 'Pending Review'] }, 1, 0] },
          },
          rejected: {
            $sum: { $cond: [{ $eq: ['$status', 'Rejected'] }, 1, 0] },
          },
          complianceFailures: {
            $sum: { $cond: [{ $eq: ['$compliancePassed', false] }, 1, 0] },
          },
        },
      },
    ]);

    const countsMap = new Map(assetCounts.map((c) => [c._id.toString(), c]));

    const enriched = campaigns.map((c) => ({
      ...c.toObject(),
      assetSummary: countsMap.get(c._id.toString()) || {
        total: 0,
        approved: 0,
        pending: 0,
        rejected: 0,
        complianceFailures: 0,
      },
    }));

    res.json({
      success: true,
      data: enriched,
    });
  } catch (err) {
    next(err);
  }
}

export async function getCampaignById(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id)
      .populate('brief')
      .populate('createdBy', 'name email role')
      .populate('planApprovedBy', 'name email')
      .populate('launchedBy', 'name email');

    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    const [recommendations, assets] = await Promise.all([
      Recommendation.find({ campaign: campaign._id }).sort({ isPaid: -1, budget: -1 }),
      CampaignAsset.find({ campaign: campaign._id }).sort({ createdAt: 1 }),
    ]);

    res.json({
      success: true,
      data: {
        campaign,
        brief: campaign.brief,
        recommendations,
        assets,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateCampaign(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Launched campaigns cannot be edited.', 400);
    }

    const data = req.body;
    const brief = await CampaignBrief.findOne({ campaign: campaign._id });
    if (!brief) {
      throw new AppError('Campaign brief not found.', 404);
    }

    const hadApprovedPlan = campaign.planApproved;
    const deletedAssets = await CampaignAsset.countDocuments({ campaign: campaign._id });

    if (data.totalBudget !== undefined && data.totalBudget < campaign.selectedBudget) {
      throw new AppError(
        `New total budget ($${data.totalBudget.toLocaleString()}) cannot be less than the currently selected channel budget ($${campaign.selectedBudget.toLocaleString()}). Adjust channel budgets first.`,
        400
      );
    }

    if (data.title !== undefined) {
      campaign.title = data.title;
      brief.title = data.title;
    }
    if (data.eventType !== undefined) {
      campaign.eventType = data.eventType;
      brief.eventType = data.eventType;
    }
    if (data.program !== undefined) {
      campaign.program = data.program;
      brief.program = data.program;
    }
    if (data.eventDate !== undefined) brief.eventDate = new Date(data.eventDate);
    if (data.eventTime !== undefined) brief.eventTime = data.eventTime;
    if (data.timeZone !== undefined) brief.timeZone = data.timeZone;
    if (data.targetAudience !== undefined) brief.targetAudience = data.targetAudience;
    if (data.notes !== undefined) brief.notes = data.notes;
    if (data.registrationGoal !== undefined) {
      campaign.registrationGoal = data.registrationGoal;
      brief.registrationGoal = data.registrationGoal;
    }
    if (data.totalBudget !== undefined) {
      campaign.totalBudget = data.totalBudget;
      brief.totalBudget = data.totalBudget;
    }

    // Invalidate plan approval and stale drafts when brief changes
    if (hadApprovedPlan || deletedAssets > 0) {
      campaign.planApproved = false;
      campaign.planApprovedAt = null;
      campaign.planApprovedBy = null;
      campaign.status = CAMPAIGN_STATUSES.PLAN_READY;
      await CampaignAsset.deleteMany({ campaign: campaign._id });
    }

    await brief.save();
    await campaign.save();

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.BRIEF_UPDATED,
      campaignId: campaign._id,
      metadata: {
        updatedFields: Object.keys(data),
        approvalInvalidated: hadApprovedPlan,
        staleAssetsRemoved: deletedAssets,
      },
    });

    res.json({
      success: true,
      message: hadApprovedPlan
        ? 'Campaign brief updated. Plan approval and previous drafts have been invalidated and must be re-approved.'
        : 'Campaign brief updated.',
      data: { campaign, brief },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteCampaign(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Launched campaigns cannot be deleted for compliance reasons.', 400);
    }

    await Promise.all([
      CampaignBrief.deleteMany({ campaign: campaign._id }),
      Recommendation.deleteMany({ campaign: campaign._id }),
      CampaignAsset.deleteMany({ campaign: campaign._id }),
      Campaign.deleteOne({ _id: campaign._id }),
    ]);

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.CAMPAIGN_DELETED,
      campaignId: campaign._id,
      metadata: { title: campaign.title },
    });

    res.json({
      success: true,
      message: 'Campaign deleted successfully.',
    });
  } catch (err) {
    next(err);
  }
}

export async function generateRecommendations(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) throw new AppError('Campaign not found.', 404);
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Cannot regenerate recommendations for a launched campaign.', 400);
    }

    const brief = await CampaignBrief.findOne({ campaign: campaign._id });
    if (!brief) throw new AppError('Campaign brief not found.', 404);

    await Recommendation.deleteMany({ campaign: campaign._id });
    const recInputs = generateChannelRecommendations(brief);
    const recommendations = await Recommendation.insertMany(
      recInputs.map((r) => ({ ...r, campaign: campaign._id }))
    );

    const selectedBudget = recommendations
      .filter((r) => r.selected && r.isPaid)
      .reduce((sum, r) => sum + r.budget, 0);
    const estimatedRegistrations = recommendations
      .filter((r) => r.selected)
      .reduce((sum, r) => sum + r.estimatedRegistrations, 0);

    const staleAssetsRemoved = await CampaignAsset.countDocuments({ campaign: campaign._id });
    if (staleAssetsRemoved > 0) {
      await CampaignAsset.deleteMany({ campaign: campaign._id });
    }

    campaign.selectedBudget = selectedBudget;
    campaign.estimatedRegistrations = estimatedRegistrations;
    campaign.selectedChannels = recommendations.filter((r) => r.selected).map((r) => r.channelKey);
    campaign.planApproved = false;
    campaign.planApprovedAt = null;
    campaign.planApprovedBy = null;
    campaign.status = CAMPAIGN_STATUSES.PLAN_READY;
    await campaign.save();

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.RECOMMENDATIONS_GENERATED,
      campaignId: campaign._id,
      metadata: { count: recommendations.length, staleAssetsRemoved },
    });

    res.json({
      success: true,
      message: 'Channel recommendations generated.',
      data: { campaign, recommendations },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateRecommendations(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) throw new AppError('Campaign not found.', 404);
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Cannot modify channel plan after campaign launch.', 400);
    }

    const existingRecs = await Recommendation.find({ campaign: campaign._id });
    if (existingRecs.length === 0) {
      throw new AppError('No recommendations found. Generate recommendations first.', 400);
    }

    const updates = req.body.recommendations;

    // Validate budgets, CPR, and calculate totals before persisting
    let proposedPaidBudget = 0;
    const prepared = existingRecs.map((doc) => {
      const incoming = updates.find((u) => u.channelKey === doc.channelKey);
      const selected = incoming ? incoming.selected : doc.selected;
      const budget = incoming !== undefined ? Number(incoming.budget) : doc.budget;
      const cpr =
        incoming && incoming.cpr !== undefined ? Number(incoming.cpr) : doc.cpr;

      if (budget < 0) {
        throw new AppError(`Budget for ${doc.channelName} cannot be negative.`, 400);
      }

      if (doc.isPaid && (!Number.isFinite(cpr) || cpr <= 0)) {
        throw new AppError(`Cost per registration (CPR) for ${doc.channelName} must be greater than zero.`, 400);
      }

      const finalBudget = doc.isPaid ? budget : 0;
      if (selected && doc.isPaid) {
        proposedPaidBudget += finalBudget;
      }

      return { doc, selected, budget: finalBudget, cpr: doc.isPaid ? cpr : 0 };
    });

    if (proposedPaidBudget > campaign.totalBudget) {
      throw new AppError(
        `Selected paid budget ($${proposedPaidBudget.toLocaleString()}) exceeds the available campaign budget ($${campaign.totalBudget.toLocaleString()}).`,
        400
      );
    }

    let totalEstimatedRegistrations = 0;
    const selectedChannels = [];

    for (const item of prepared) {
      const estimatedRegistrations = calculateEstimatedRegistrations({
        isPaid: item.doc.isPaid,
        budget: item.budget,
        cpr: item.cpr,
        estimatedBaseRegistrations: item.doc.estimatedBaseRegistrations,
      });

      item.doc.selected = item.selected;
      item.doc.budget = item.budget;
      item.doc.cpr = item.cpr;
      item.doc.estimatedRegistrations = estimatedRegistrations;
      item.doc.budgetSharePercent =
        campaign.totalBudget > 0
          ? Number(((item.budget / campaign.totalBudget) * 100).toFixed(1))
          : 0;
      await item.doc.save();

      if (item.selected) {
        selectedChannels.push(item.doc.channelKey);
        totalEstimatedRegistrations += estimatedRegistrations;
      }
    }

    // If plan was previously approved or assets exist, invalidate approval and stale drafts
    const wasApproved = campaign.planApproved;
    const staleAssetsRemoved = await CampaignAsset.countDocuments({ campaign: campaign._id });
    campaign.selectedBudget = proposedPaidBudget;
    campaign.estimatedRegistrations = totalEstimatedRegistrations;
    campaign.selectedChannels = selectedChannels;
    if (wasApproved || staleAssetsRemoved > 0) {
      campaign.planApproved = false;
      campaign.planApprovedAt = null;
      campaign.planApprovedBy = null;
      campaign.status = CAMPAIGN_STATUSES.PLAN_READY;
      if (staleAssetsRemoved > 0) {
        await CampaignAsset.deleteMany({ campaign: campaign._id });
      }
    }
    await campaign.save();

    const updatedRecs = await Recommendation.find({ campaign: campaign._id }).sort({
      isPaid: -1,
      budget: -1,
    });

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.RECOMMENDATIONS_UPDATED,
      campaignId: campaign._id,
      metadata: {
        selectedChannels,
        selectedBudget: proposedPaidBudget,
        estimatedRegistrations: totalEstimatedRegistrations,
        approvalInvalidated: wasApproved,
        staleAssetsRemoved,
      },
    });

    res.json({
      success: true,
      message: 'Channel recommendations updated.',
      data: {
        campaign,
        recommendations: updatedRecs,
        remainingBudget: Math.max(0, campaign.totalBudget - proposedPaidBudget),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function approvePlan(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) throw new AppError('Campaign not found.', 404);
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Campaign is already launched.', 400);
    }

    const selectedRecs = await Recommendation.find({
      campaign: campaign._id,
      selected: true,
    });

    if (selectedRecs.length === 0) {
      throw new AppError('Select at least one channel before approving the campaign plan.', 400);
    }

    const selectedPaidBudget = selectedRecs.reduce(
      (sum, r) => sum + (r.isPaid ? r.budget : 0),
      0
    );

    if (selectedPaidBudget > campaign.totalBudget) {
      throw new AppError(
        `Selected budget ($${selectedPaidBudget.toLocaleString()}) exceeds total available budget ($${campaign.totalBudget.toLocaleString()}).`,
        400
      );
    }

    const estimatedRegistrations = selectedRecs.reduce(
      (sum, r) => sum + r.estimatedRegistrations,
      0
    );

    campaign.selectedBudget = selectedPaidBudget;
    campaign.estimatedRegistrations = estimatedRegistrations;
    campaign.selectedChannels = selectedRecs.map((r) => r.channelKey);
    campaign.planApproved = true;
    campaign.planApprovedAt = new Date();
    campaign.planApprovedBy = req.user._id;
    campaign.status = CAMPAIGN_STATUSES.PLAN_APPROVED;
    await campaign.save();

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.PLAN_APPROVED,
      campaignId: campaign._id,
      metadata: {
        selectedChannels: campaign.selectedChannels,
        selectedBudget: selectedPaidBudget,
        estimatedRegistrations,
      },
    });

    res.json({
      success: true,
      message: 'Campaign plan approved. You can now generate assets in Draft Studio.',
      data: campaign,
    });
  } catch (err) {
    next(err);
  }
}
