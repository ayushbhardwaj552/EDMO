import mongoose from 'mongoose';
import { CAMPAIGN_STATUSES, EVENT_TYPES, PROGRAMS } from '../config/constants.js';

const campaignSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    eventType: {
      type: String,
      enum: EVENT_TYPES,
      required: true,
    },
    program: {
      type: String,
      enum: PROGRAMS,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(CAMPAIGN_STATUSES),
      default: CAMPAIGN_STATUSES.DRAFT,
      index: true,
    },
    totalBudget: {
      type: Number,
      required: true,
      min: 1,
    },
    selectedBudget: {
      type: Number,
      default: 0,
      min: 0,
    },
    registrationGoal: {
      type: Number,
      required: true,
      min: 1,
    },
    estimatedRegistrations: {
      type: Number,
      default: 0,
      min: 0,
    },
    selectedChannels: [
      {
        type: String,
        trim: true,
      },
    ],
    planApproved: {
      type: Boolean,
      default: false,
    },
    planApprovedAt: {
      type: Date,
      default: null,
    },
    planApprovedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    launchedAt: {
      type: Date,
      default: null,
    },
    launchedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    launchedChannels: [
      {
        channelKey: String,
        channelName: String,
        budget: Number,
        cpr: Number,
        estimatedRegistrations: Number,
        status: { type: String, default: 'Simulated Active' },
      },
    ],
    isSimulated: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    brief: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CampaignBrief',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

campaignSchema.index({ createdAt: -1 });
campaignSchema.index({ status: 1, program: 1 });

export const Campaign = mongoose.model('Campaign', campaignSchema);
