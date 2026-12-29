import mongoose from 'mongoose';

const recommendationSchema = new mongoose.Schema(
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
    channelName: {
      type: String,
      required: true,
      trim: true,
    },
    icon: {
      type: String,
      default: 'megaphone',
    },
    isPaid: {
      type: Boolean,
      default: true,
    },
    targetAudience: {
      type: String,
      required: true,
      trim: true,
    },
    objective: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    budget: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    cpr: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    estimatedBaseRegistrations: {
      type: Number,
      default: 0,
      min: 0,
    },
    estimatedRegistrations: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    budgetSharePercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    selected: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

recommendationSchema.index({ campaign: 1, channelKey: 1 }, { unique: true });

export const Recommendation = mongoose.model('Recommendation', recommendationSchema);
