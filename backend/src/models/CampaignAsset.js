import mongoose from 'mongoose';
import { ASSET_STATUSES } from '../config/constants.js';

const complianceIssueSchema = new mongoose.Schema(
  {
    rule: { type: String, required: true },
    field: { type: String, required: true },
    message: { type: String, required: true },
    severity: { type: String, enum: ['error', 'warning'], default: 'error' },
  },
  { _id: false }
);

const campaignAssetSchema = new mongoose.Schema(
  {
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: true,
      index: true,
    },
    channelKey: {
      type: String,
      required: true,
      trim: true,
    },
    assetType: {
      type: String,
      enum: [
        'meta_ad',
        'linkedin_ad',
        'google_search_ad',
        'retargeting',
        'organic_social',
        'email_campaign',
        'landing_page',
        'registration_form',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(ASSET_STATUSES),
      default: ASSET_STATUSES.PENDING_REVIEW,
      index: true,
    },
    compliancePassed: {
      type: Boolean,
      default: true,
    },
    complianceIssues: {
      type: [complianceIssueSchema],
      default: [],
    },
    generatorProvider: {
      type: String,
      enum: ['template', 'openrouter'],
      default: 'template',
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    requiredForLaunch: {
      type: Boolean,
      default: true,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    lastEditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

campaignAssetSchema.index({ campaign: 1, assetType: 1 });
campaignAssetSchema.index({ campaign: 1, status: 1 });

export const CampaignAsset = mongoose.model('CampaignAsset', campaignAssetSchema);
