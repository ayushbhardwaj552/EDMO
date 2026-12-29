import { Campaign } from '../models/Campaign.js';
import { Recommendation } from '../models/Recommendation.js';
import { CampaignAsset } from '../models/CampaignAsset.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  ASSET_STATUSES,
  AUDIT_ACTIONS,
  CAMPAIGN_STATUSES,
} from '../config/constants.js';
import { validateAssetCompliance } from '../services/complianceEngine.js';
import { logAudit } from '../services/auditService.js';

export async function launchCampaign(req, res, next) {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) throw new AppError('Campaign not found.', 404);

    // Prevent duplicate launches
    if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED || campaign.launchedAt) {
      throw new AppError('This campaign has already been launched.', 409);
    }

    // Rule 1: Campaign plan must be approved
    if (!campaign.planApproved) {
      throw new AppError('Campaign plan must be approved before launching.', 400);
    }

    const [selectedRecs, assets] = await Promise.all([
      Recommendation.find({ campaign: campaign._id, selected: true }),
      CampaignAsset.find({ campaign: campaign._id }),
    ]);

    if (selectedRecs.length === 0) {
      throw new AppError('At least one channel must be selected before launching.', 400);
    }

    if (assets.length === 0) {
      throw new AppError('Campaign assets must be generated and approved before launching.', 400);
    }

    // Rule 2: Every required asset must be approved
    const unapprovedAssets = assets.filter(
      (a) => a.requiredForLaunch && a.status !== ASSET_STATUSES.APPROVED
    );
    if (unapprovedAssets.length > 0) {
      throw new AppError(
        `Cannot launch campaign: ${unapprovedAssets.length} required asset(s) are not yet approved.`,
        400,
        unapprovedAssets.map((a) => ({
          assetId: a._id,
          title: a.title,
          status: a.status,
        }))
      );
    }

    // Rule 3: Every asset must pass compliance checks right now
    const complianceFailures = [];
    for (const asset of assets) {
      const check = validateAssetCompliance(asset.assetType, asset.content);
      if (!check.passed) {
        complianceFailures.push({
          assetId: asset._id,
          title: asset.title,
          issues: check.issues,
        });
      }
    }

    if (complianceFailures.length > 0) {
      throw new AppError(
        'Cannot launch campaign: one or more assets failed compliance checks.',
        422,
        complianceFailures
      );
    }

    // Rule 4: Registration form must exist and contain email consent
    const registrationForm = assets.find((a) => a.assetType === 'registration_form');
    if (!registrationForm || registrationForm.content?.hasEmailConsent !== true) {
      throw new AppError(
        'Cannot launch campaign: a compliant registration form with email marketing consent is required.',
        400
      );
    }

    const launchedChannels = selectedRecs.map((rec) => ({
      channelKey: rec.channelKey,
      channelName: rec.channelName,
      budget: rec.isPaid ? rec.budget : 0,
      cpr: rec.isPaid ? rec.cpr : 0,
      estimatedRegistrations: rec.estimatedRegistrations,
      status: 'Simulated Active',
    }));

    // Atomic conditional update prevents concurrent duplicate launches
    const launchedCampaign = await Campaign.findOneAndUpdate(
      {
        _id: campaign._id,
        status: { $ne: CAMPAIGN_STATUSES.LAUNCHED },
        launchedAt: null,
      },
      {
        $set: {
          status: CAMPAIGN_STATUSES.LAUNCHED,
          launchedAt: new Date(),
          launchedBy: req.user._id,
          launchedChannels,
          isSimulated: true,
        },
      },
      { new: true }
    );

    if (!launchedCampaign) {
      throw new AppError('This campaign has already been launched.', 409);
    }

    await logAudit({
      user: req.user,
      action: AUDIT_ACTIONS.CAMPAIGN_LAUNCHED,
      campaignId: launchedCampaign._id,
      metadata: {
        simulated: true,
        launchedChannels: launchedChannels.map((c) => c.channelName),
        totalSelectedBudget: launchedCampaign.selectedBudget,
        estimatedRegistrations: launchedCampaign.estimatedRegistrations,
      },
    });

    res.json({
      success: true,
      message: 'Campaign launched successfully (simulation mode — no real ads purchased).',
      data: {
        campaign: launchedCampaign,
        launchedChannels,
        isSimulated: true,
      },
    });
  } catch (err) {
    next(err);
  }
}
