import { CHANNEL_CATALOG, CHANNEL_KEYS } from '../config/constants.js';

/**
 * Calculates estimated registrations safely without dividing by zero.
 */
export function calculateEstimatedRegistrations({ isPaid, budget, cpr, estimatedBaseRegistrations = 0 }) {
  const safeBudget = Number(budget) > 0 ? Number(budget) : 0;
  if (!isPaid) {
    return Math.max(0, Math.round(Number(estimatedBaseRegistrations) || 0));
  }
  const safeCpr = Number(cpr);
  if (!Number.isFinite(safeCpr) || safeCpr <= 0) {
    return 0;
  }
  return Math.round(safeBudget / safeCpr);
}

/**
 * Program-aware CPR tuning so recommendations feel realistic and tailored.
 */
function getProgramCpr(channelKey, program) {
  const base = CHANNEL_CATALOG[channelKey].defaultCpr;
  if (!CHANNEL_CATALOG[channelKey].isPaid) return 0;

  const multiplierMap = {
    'Online MBA': 1.15,
    'MS Computer Science': 1.05,
    'Data Science': 1.08,
    Engineering: 1.0,
    BBA: 0.85,
  };
  const multiplier = multiplierMap[program] || 1.0;
  return Math.round(base * multiplier);
}

function getChannelReason(channelKey, program, eventType) {
  const reasons = {
    [CHANNEL_KEYS.LINKEDIN_ADS]: `Strong targeting by job title, degree background, and industry for prospective ${program} candidates attending a ${eventType}.`,
    [CHANNEL_KEYS.META_ADS]: `High visual reach and efficient cost per registration to drive broad awareness for the ${eventType}.`,
    [CHANNEL_KEYS.GOOGLE_SEARCH_ADS]: `Captures high-intent prospective learners actively searching for ${program} programs and upcoming events.`,
    [CHANNEL_KEYS.RETARGETING]: `Delivers the lowest cost per registration by re-engaging warm website visitors and prior inquiry starters.`,
    [CHANNEL_KEYS.ORGANIC_SOCIAL]: `Zero paid spend channel leveraging Connected University social feeds, faculty posts, and alumni amplification.`,
    [CHANNEL_KEYS.EMAIL_MARKETING]: `Zero paid media cost activating existing CRM inquiries and nurture lists with high conversion intent.`,
  };
  return reasons[channelKey] || 'Recommended channel to support event registration goals.';
}

function getAudienceSegment(channelKey, targetAudience, program) {
  const segments = {
    [CHANNEL_KEYS.LINKEDIN_ADS]: `Professionals & graduates matching: ${targetAudience}`,
    [CHANNEL_KEYS.META_ADS]: `Lookalike & interest-based prospects: ${targetAudience}`,
    [CHANNEL_KEYS.GOOGLE_SEARCH_ADS]: `Active searchers for "${program}" & related keywords`,
    [CHANNEL_KEYS.RETARGETING]: `Website visitors, brochure downloaders & partial form starters`,
    [CHANNEL_KEYS.ORGANIC_SOCIAL]: `University followers, alumni networks & student communities`,
    [CHANNEL_KEYS.EMAIL_MARKETING]: `Warm CRM inquiry database & past event registrants`,
  };
  return segments[channelKey] || targetAudience;
}

/**
 * Generates 6 tailored channel recommendations for a campaign brief.
 * Allocates paid budget proportionally across the 4 paid channels so the
 * initial default recommendation never exceeds totalBudget.
 */
export function generateChannelRecommendations(brief) {
  const totalBudget = Number(brief.totalBudget) || 0;
  const program = brief.program;
  const eventType = brief.eventType;

  // Weight adjustments by program
  const weights = {
    [CHANNEL_KEYS.META_ADS]: program === 'BBA' ? 0.30 : 0.22,
    [CHANNEL_KEYS.LINKEDIN_ADS]: program === 'Online MBA' || program === 'Data Science' ? 0.34 : 0.26,
    [CHANNEL_KEYS.GOOGLE_SEARCH_ADS]: 0.28,
    [CHANNEL_KEYS.RETARGETING]: 0.16,
  };

  // Normalize weights so they sum to 1.0
  const weightSum = Object.values(weights).reduce((acc, w) => acc + w, 0);
  const orderedKeys = [
    CHANNEL_KEYS.LINKEDIN_ADS,
    CHANNEL_KEYS.META_ADS,
    CHANNEL_KEYS.GOOGLE_SEARCH_ADS,
    CHANNEL_KEYS.RETARGETING,
    CHANNEL_KEYS.ORGANIC_SOCIAL,
    CHANNEL_KEYS.EMAIL_MARKETING,
  ];

  let allocatedSoFar = 0;
  const paidKeys = orderedKeys.filter((k) => CHANNEL_CATALOG[k].isPaid);

  return orderedKeys.map((channelKey) => {
    const meta = CHANNEL_CATALOG[channelKey];
    const cpr = getProgramCpr(channelKey, program);

    let budget = 0;
    if (meta.isPaid && totalBudget > 0) {
      const isLastPaid = channelKey === paidKeys[paidKeys.length - 1];
      if (isLastPaid) {
        budget = Math.max(0, Math.round(totalBudget - allocatedSoFar));
      } else {
        budget = Math.round((totalBudget * weights[channelKey]) / weightSum);
        allocatedSoFar += budget;
      }
    }

    const estimatedBaseRegistrations = meta.isPaid
      ? 0
      : Math.max(
          10,
          Math.round((meta.estimatedBaseRegistrations || 20) * (brief.registrationGoal >= 200 ? 1.25 : 1.0))
        );

    const estimatedRegistrations = calculateEstimatedRegistrations({
      isPaid: meta.isPaid,
      budget,
      cpr,
      estimatedBaseRegistrations,
    });

    const budgetSharePercent =
      totalBudget > 0 ? Number(((budget / totalBudget) * 100).toFixed(1)) : 0;

    return {
      channelKey: meta.key,
      channelName: meta.name,
      icon: meta.icon,
      isPaid: meta.isPaid,
      targetAudience: getAudienceSegment(channelKey, brief.targetAudience, program),
      objective: meta.objective,
      reason: getChannelReason(channelKey, program, eventType),
      budget,
      cpr,
      estimatedBaseRegistrations,
      estimatedRegistrations,
      budgetSharePercent,
      selected: true,
    };
  });
}
