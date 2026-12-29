import { User } from '../models/User.js';
import { getGeneratorStatus } from '../services/textGenerator/factory.js';
import { CHANNEL_CATALOG, GOOGLE_HEADLINE_MAX, GOOGLE_DESCRIPTION_MAX } from '../config/constants.js';

export async function listTeamMembers(_req, res, next) {
  try {
    const users = await User.find().sort({ role: -1, createdAt: 1 });
    res.json({
      success: true,
      data: users.map((u) => u.toSafeJSON()),
    });
  } catch (err) {
    next(err);
  }
}

export async function getSystemSettings(_req, res) {
  res.json({
    success: true,
    data: {
      institution: 'Connected University',
      product: 'EDMO 360',
      subtitle: 'Agentic Admissions & Campaign Intelligence',
      simulationMode: true,
      textGenerator: getGeneratorStatus(),
      complianceRules: {
        googleHeadlineMax: GOOGLE_HEADLINE_MAX,
        googleDescriptionMax: GOOGLE_DESCRIPTION_MAX,
        prohibitedClaimsDetection: true,
        requireEmailConsent: true,
        requireAssetCompleteness: true,
      },
      channelDefaults: Object.values(CHANNEL_CATALOG),
    },
  });
}
