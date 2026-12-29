import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    userRole: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      default: null,
      index: true,
    },
    assetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CampaignAsset',
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true,
      index: true,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

// Enforce immutability at the Mongoose layer
auditLogSchema.pre('findOneAndUpdate', function blockUpdate() {
  throw new Error('Audit logs are immutable and cannot be updated.');
});
auditLogSchema.pre('updateOne', function blockUpdate() {
  throw new Error('Audit logs are immutable and cannot be updated.');
});
auditLogSchema.pre('updateMany', function blockUpdate() {
  throw new Error('Audit logs are immutable and cannot be updated.');
});
auditLogSchema.pre('deleteOne', function blockDelete() {
  throw new Error('Audit logs are immutable and cannot be deleted.');
});
auditLogSchema.pre('deleteMany', function blockDelete() {
  throw new Error('Audit logs are immutable and cannot be deleted.');
});

auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
