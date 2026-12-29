import { AuditLog } from '../models/AuditLog.js';

export async function logAudit({
  user,
  action,
  campaignId = null,
  assetId = null,
  metadata = {},
  session = null,
}) {
  if (!user) return null;

  const entry = {
    userId: user._id || user.id,
    userEmail: user.email,
    userRole: user.role,
    action,
    campaignId,
    assetId,
    metadata,
    timestamp: new Date(),
  };

  if (session) {
    const [doc] = await AuditLog.create([entry], { session });
    return doc;
  }

  return AuditLog.create(entry);
}
