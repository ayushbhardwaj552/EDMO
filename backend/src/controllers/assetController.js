import { Campaign } from '../models/Campaign.js';
import { CampaignBrief } from '../models/CampaignBrief.js';
import { Recommendation } from '../models/Recommendation.js';
import { CampaignAsset } from '../models/CampaignAsset.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  ASSET_STATUSES,
  AUDIT_ACTIONS,
  CAMPAIGN_STATUSES,
  CHANNEL_CATALOG,
} from '../config/constants.js';
import { createTextGenerator } from '../services/textGenerator/factory.js';
import { validateAssetCompliance } from '../services/complianceEngine.js';
import { logAudit } from '../services/auditService.js';

async function syncCampaignStatusFromAssets(campaignId) {
  const campaign = await Campaign.findById(campaignId);
  if (!campaign || campaign.status === CAMPAIGN_STATUSES.LAUNCHED) return campaign;

  const assets = await CampaignAsset.find({ campaign: campaignId });
  if (assets.length === 0) return campaign;

  const allApprovedAndCompliant = assets.every(
    (a) => a.status === ASSET_STATUSES.APPROVED && a.compliancePassed
  );

  if (allApprovedAndCompliant && campaign.planApproved) {
    campaign.status = CAMPAIGN_STATUSES.READY_TO_LAUNCH;
  } else if (campaign.planApproved) {
    campaign.status = CAMPAIGN_STATUSES.IN_REVIEW;
  }

  await campaign.save();
  return campaign;
}

export async function listCampaignAssets(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) throw new AppError('Campaign not found.', 404);

    const assets = await CampaignAsset.find({ campaign: campaign._id })
      .populate('approvedBy', 'name email')
      .populate('rejectedBy', 'name email')
      .sort({ createdAt: 1 });

    const summary = {
      total: assets.length,
      approved: assets.filter((a) => a.status === ASSET_STATUSES.APPROVED).length,
      pending: assets.filter(
        (a) => a.status === ASSET_STATUSES.PENDING_REVIEW || a.status === ASSET_STATUSES.DRAFT
      ).length,
      rejected: assets.filter((a) => a.status === ASSET_STATUSES.REJECTED).length,
      complianceFailures: assets.filter((a) => !a.compliancePassed).length,
    };

    res.json({
      success: true,
      data: assets,
      summary,
    });
  } catch (err) {
    next(err);
  }
}

export async function generateCampaignAssets(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) throw new AppError('Campaign not found.', 404);

    if (!campaign.planApproved) {
      throw new AppError(
        'Campaign plan must be approved before generating draft assets.',
        400
      );
    }

    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Cannot regenerate assets for a launched campaign.', 400);
    }

    const brief = await CampaignBrief.findOne({ campaign: campaign._id });
    if (!brief) throw new AppError('Campaign brief not found.', 404);

    const selectedRecs = await Recommendation.find({
      campaign: campaign._id,
      selected: true,
    });

    if (selectedRecs.length === 0) {
      throw new AppError('No selected channels found for this campaign.', 400);
    }

    const provider = req.body?.provider || 'auto';
    const generator = createTextGenerator(provider);

    // Build asset generation queue: one asset per selected channel + landing page + registration form
    const queue = selectedRecs.map((rec) => ({
      channelKey: rec.channelKey,
      assetType: CHANNEL_CATALOG[rec.channelKey]?.assetType || 'meta_ad',
    }));

    queue.push(
      { channelKey: 'landing_page', assetType: 'landing_page' },
      { channelKey: 'registration_form', assetType: 'registration_form' }
    );

    // Replace existing drafts for this campaign
    await CampaignAsset.deleteMany({ campaign: campaign._id });

    const createdAssets = [];
    let anyFallback = false;
    let fallbackReason = null;
    for (const item of queue) {
      const generated = await generator.generateAsset({
        assetType: item.assetType,
        brief,
      });

      if (generated.fallbackUsed) {
        anyFallback = true;
        fallbackReason = generated.fallbackReason || fallbackReason;
      }

      const compliance = validateAssetCompliance(item.assetType, generated.content);

      const asset = await CampaignAsset.create({
        campaign: campaign._id,
        channelKey: item.channelKey,
        assetType: item.assetType,
        title: generated.title,
        content: generated.content,
        status: ASSET_STATUSES.PENDING_REVIEW,
        compliancePassed: compliance.passed,
        complianceIssues: compliance.issues,
        generatorProvider: generated.provider,
        version: 1,
        requiredForLaunch: true,
        lastEditedBy: req.user._id,
      });

      createdAssets.push(asset);
    }

    campaign.status = CAMPAIGN_STATUSES.ASSETS_GENERATED;
    await campaign.save();

    const usedProviders = [...new Set(createdAssets.map((a) => a.generatorProvider))];
    const effectiveProvider = usedProviders.length === 1 ? usedProviders[0] : usedProviders.join(',');

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.ASSETS_GENERATED,
      campaignId: campaign._id,
      metadata: {
        count: createdAssets.length,
        provider: effectiveProvider,
        fallbackUsed: anyFallback,
        ...(fallbackReason ? { fallbackReason } : {}),
      },
    });

    res.status(201).json({
      success: true,
      message: anyFallback
        ? `${createdAssets.length} assets generated using offline template fallback (Gemini unavailable: ${fallbackReason}).`
        : `${createdAssets.length} assets generated using ${effectiveProvider} generator.`,
      provider: effectiveProvider,
      fallbackUsed: anyFallback,
      ...(fallbackReason ? { fallbackReason } : {}),
      data: createdAssets,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAsset(req, res, next) {
  try {
    const asset = await CampaignAsset.findById(req.params.id);
    if (!asset) throw new AppError('Asset not found.', 404);

    const campaign = await Campaign.findById(asset.campaign);
    if (!campaign) throw new AppError('Parent campaign not found.', 404);
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Assets cannot be edited after the campaign is launched.', 400);
    }

    const wasApproved = asset.status === ASSET_STATUSES.APPROVED;

    if (req.body.title) asset.title = req.body.title;
    asset.content = req.body.content;
    asset.markModified('content');

    const compliance = validateAssetCompliance(asset.assetType, asset.content);
    asset.compliancePassed = compliance.passed;
    asset.complianceIssues = compliance.issues;
    asset.version += 1;
    asset.lastEditedBy = req.user._id;

    // Rule: Editing an approved asset MUST reset its approval status
    asset.status = ASSET_STATUSES.PENDING_REVIEW;
    asset.approvedAt = null;
    asset.approvedBy = null;
    asset.rejectionReason = '';

    await asset.save();
    await syncCampaignStatusFromAssets(campaign._id);

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.ASSET_EDITED,
      campaignId: campaign._id,
      assetId: asset._id,
      metadata: {
        assetType: asset.assetType,
        version: asset.version,
        approvalReset: wasApproved,
        compliancePassed: compliance.passed,
      },
    });

    res.json({
      success: true,
      message: wasApproved
        ? 'Asset updated. Previous approval has been reset and requires re-review.'
        : 'Asset updated and validated.',
      data: asset,
    });
  } catch (err) {
    next(err);
  }
}

export async function regenerateAsset(req, res, next) {
  try {
    const asset = await CampaignAsset.findById(req.params.id);
    if (!asset) throw new AppError('Asset not found.', 404);

    const campaign = await Campaign.findById(asset.campaign);
    if (!campaign) throw new AppError('Parent campaign not found.', 404);
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Assets cannot be regenerated after the campaign is launched.', 400);
    }

    const brief = await CampaignBrief.findOne({ campaign: campaign._id });
    if (!brief) throw new AppError('Campaign brief not found.', 404);

    const provider = req.body?.provider || 'auto';
    const generator = createTextGenerator(provider);
    const wasApproved = asset.status === ASSET_STATUSES.APPROVED;

    const generated = await generator.generateAsset({
      assetType: asset.assetType,
      brief,
      variationSeed: asset.version,
    });

    const compliance = validateAssetCompliance(asset.assetType, generated.content);

    asset.title = generated.title;
    asset.content = generated.content;
    asset.markModified('content');
    asset.generatorProvider = generated.provider;
    asset.compliancePassed = compliance.passed;
    asset.complianceIssues = compliance.issues;
    asset.version += 1;
    asset.lastEditedBy = req.user._id;

    // Rule: Regenerating an approved asset MUST reset its approval status
    asset.status = ASSET_STATUSES.PENDING_REVIEW;
    asset.approvedAt = null;
    asset.approvedBy = null;
    asset.rejectionReason = '';

    await asset.save();
    await syncCampaignStatusFromAssets(campaign._id);

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.ASSET_REGENERATED,
      campaignId: campaign._id,
      assetId: asset._id,
      metadata: {
        assetType: asset.assetType,
        provider: generated.provider,
        version: asset.version,
        approvalReset: wasApproved,
      },
    });

    res.json({
      success: true,
      message: wasApproved
        ? `Asset regenerated using ${generated.provider}. Previous approval has been reset.`
        : `Asset regenerated using ${generated.provider} successfully.`,
      provider: generated.provider,
      fallbackUsed: Boolean(generated.fallbackUsed),
      ...(generated.fallbackReason ? { fallbackReason: generated.fallbackReason } : {}),
      data: asset,
    });
  } catch (err) {
    next(err);
  }
}

export async function validateAsset(req, res, next) {
  try {
    const asset = await CampaignAsset.findById(req.params.id);
    if (!asset) throw new AppError('Asset not found.', 404);

    const contentToCheck = req.body?.content || asset.content;
    const compliance = validateAssetCompliance(asset.assetType, contentToCheck);

    // Only persist check result when validating saved asset content
    if (!req.body?.content) {
      asset.compliancePassed = compliance.passed;
      asset.complianceIssues = compliance.issues;
      await asset.save();
    }

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.COMPLIANCE_CHECKED,
      campaignId: asset.campaign,
      assetId: asset._id,
      metadata: {
        passed: compliance.passed,
        issueCount: compliance.issues.length,
      },
    });

    res.json({
      success: true,
      data: {
        assetId: asset._id,
        passed: compliance.passed,
        issues: compliance.issues,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function approveAsset(req, res, next) {
  try {
    const asset = await CampaignAsset.findById(req.params.id);
    if (!asset) throw new AppError('Asset not found.', 404);

    const campaign = await Campaign.findById(asset.campaign);
    if (!campaign) throw new AppError('Parent campaign not found.', 404);

    if (!campaign.planApproved) {
      throw new AppError(
        'Campaign plan must be approved before approving individual assets.',
        400
      );
    }

    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Campaign is already launched.', 400);
    }

    // Re-run server-side compliance validation (never trust cached flags)
    const compliance = validateAssetCompliance(asset.assetType, asset.content);
    asset.compliancePassed = compliance.passed;
    asset.complianceIssues = compliance.issues;

    if (!compliance.passed) {
      await asset.save();
      return res.status(422).json({
        success: false,
        message: 'Asset failed compliance validation and cannot be approved.',
        errors: compliance.issues,
        data: asset,
      });
    }

    asset.status = ASSET_STATUSES.APPROVED;
    asset.approvedAt = new Date();
    asset.approvedBy = req.user._id;
    asset.rejectedAt = null;
    asset.rejectedBy = null;
    asset.rejectionReason = '';
    await asset.save();

    await syncCampaignStatusFromAssets(campaign._id);

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.ASSET_APPROVED,
      campaignId: campaign._id,
      assetId: asset._id,
      metadata: {
        assetType: asset.assetType,
        title: asset.title,
        version: asset.version,
      },
    });

    res.json({
      success: true,
      message: 'Asset approved successfully.',
      data: asset,
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectAsset(req, res, next) {
  try {
    const asset = await CampaignAsset.findById(req.params.id);
    if (!asset) throw new AppError('Asset not found.', 404);

    const campaign = await Campaign.findById(asset.campaign);
    if (!campaign) throw new AppError('Parent campaign not found.', 404);
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
      throw new AppError('Cannot reject assets of a launched campaign.', 400);
    }

    asset.status = ASSET_STATUSES.REJECTED;
    asset.rejectedAt = new Date();
    asset.rejectedBy = req.user._id;
    asset.rejectionReason = req.body.reason;
    asset.approvedAt = null;
    asset.approvedBy = null;
    await asset.save();

    await syncCampaignStatusFromAssets(campaign._id);

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.ASSET_REJECTED,
      campaignId: campaign._id,
      assetId: asset._id,
      metadata: {
        assetType: asset.assetType,
        reason: req.body.reason,
      },
    });

    res.json({
      success: true,
      message: 'Asset rejected.',
      data: asset,
    });
  } catch (err) {
    next(err);
  }
}
