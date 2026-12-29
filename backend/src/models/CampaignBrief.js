import mongoose from 'mongoose';
import { EVENT_TYPES, PROGRAMS } from '../config/constants.js';

const campaignBriefSchema = new mongoose.Schema(
  {
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: true,
      unique: true,
      index: true,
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
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    eventDate: {
      type: Date,
      required: true,
    },
    eventTime: {
      type: String,
      required: true,
      trim: true,
    },
    timeZone: {
      type: String,
      required: true,
      trim: true,
      default: 'America/New_York',
    },
    targetAudience: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    registrationGoal: {
      type: Number,
      required: true,
      min: 1,
    },
    totalBudget: {
      type: Number,
      required: true,
      min: 1,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
  }
);

export const CampaignBrief = mongoose.model('CampaignBrief', campaignBriefSchema);
