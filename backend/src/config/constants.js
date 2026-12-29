export const ROLES = {
  MARKETING: 'marketing',
  ADVISOR: 'advisor',
};

export const EVENT_TYPES = [
  'Webinar',
  'Open House',
  'Virtual Information Session',
  'Campus Tour',
  'Workshop',
];

export const PROGRAMS = [
  'Online MBA',
  'MS Computer Science',
  'BBA',
  'Data Science',
  'Engineering',
];

export const CAMPAIGN_STATUSES = {
  DRAFT: 'Draft',
  PLAN_READY: 'Plan Ready',
  PLAN_APPROVED: 'Plan Approved',
  ASSETS_GENERATED: 'Assets Generated',
  IN_REVIEW: 'In Review',
  READY_TO_LAUNCH: 'Ready to Launch',
  LAUNCHED: 'Launched',
};

export const ASSET_STATUSES = {
  DRAFT: 'Draft',
  PENDING_REVIEW: 'Pending Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export const CHANNEL_KEYS = {
  META_ADS: 'meta_ads',
  LINKEDIN_ADS: 'linkedin_ads',
  GOOGLE_SEARCH_ADS: 'google_search_ads',
  RETARGETING: 'retargeting',
  ORGANIC_SOCIAL: 'organic_social',
  EMAIL_MARKETING: 'email_marketing',
};

export const CHANNEL_CATALOG = {
  [CHANNEL_KEYS.META_ADS]: {
    key: CHANNEL_KEYS.META_ADS,
    name: 'Meta Ads',
    icon: 'share-2',
    isPaid: true,
    defaultCpr: 28,
    baseWeight: 0.25,
    objective: 'Lead Generation & Event Registration',
    assetType: 'meta_ad',
  },
  [CHANNEL_KEYS.LINKEDIN_ADS]: {
    key: CHANNEL_KEYS.LINKEDIN_ADS,
    name: 'LinkedIn Ads',
    icon: 'briefcase',
    isPaid: true,
    defaultCpr: 42,
    baseWeight: 0.30,
    objective: 'High-Intent Graduate & Professional Leads',
    assetType: 'linkedin_ad',
  },
  [CHANNEL_KEYS.GOOGLE_SEARCH_ADS]: {
    key: CHANNEL_KEYS.GOOGLE_SEARCH_ADS,
    name: 'Google Search Ads',
    icon: 'search',
    isPaid: true,
    defaultCpr: 34,
    baseWeight: 0.25,
    objective: 'Capture Active Program Search Demand',
    assetType: 'google_search_ad',
  },
  [CHANNEL_KEYS.RETARGETING]: {
    key: CHANNEL_KEYS.RETARGETING,
    name: 'Retargeting',
    icon: 'repeat',
    isPaid: true,
    defaultCpr: 19,
    baseWeight: 0.20,
    objective: 'Convert Warm Website & Inquiry Visitors',
    assetType: 'retargeting',
  },
  [CHANNEL_KEYS.ORGANIC_SOCIAL]: {
    key: CHANNEL_KEYS.ORGANIC_SOCIAL,
    name: 'Organic Social Media',
    icon: 'megaphone',
    isPaid: false,
    defaultCpr: 0,
    estimatedBaseRegistrations: 22,
    objective: 'Community Reach & Alumni Amplification',
    assetType: 'organic_social',
  },
  [CHANNEL_KEYS.EMAIL_MARKETING]: {
    key: CHANNEL_KEYS.EMAIL_MARKETING,
    name: 'Email Marketing',
    icon: 'mail',
    isPaid: false,
    defaultCpr: 0,
    estimatedBaseRegistrations: 38,
    objective: 'Nurture Existing Inquiry & CRM Lists',
    assetType: 'email_campaign',
  },
};

export const GOOGLE_HEADLINE_MAX = 30;
export const GOOGLE_DESCRIPTION_MAX = 90;

export const PROHIBITED_PHRASES = [
  {
    pattern: /\bguarantee[sd]?\s+(?:you\s+)?(?:admission|acceptance)\b/i,
    label: 'Guaranteed admission or acceptance promise',
  },
  {
    pattern: /\b(?:admission|acceptance)\s+(?:is\s+)?guarantee[sd]?\b/i,
    label: 'Guaranteed admission or acceptance promise',
  },
  {
    pattern: /\b100%\s+(?:admission|acceptance|job\s+placement|placement|employment)(?:\s+rate|\s+guaranteed)?\b/i,
    label: 'Guaranteed admission or placement promise',
  },
  {
    pattern: /\bwill\s+guarantee\s+(?:admission|acceptance|a\s+job|employment|scholarship|salary|placement)\b/i,
    label: 'Guaranteed outcome promise',
  },
  {
    pattern: /\bguarantee[sd]?\s+(?:admission\s+)?results?\b/i,
    label: 'Guaranteed admission results',
  },
  {
    pattern: /\bguarantee[sd]?\s+(?:full\s+|partial\s+)?scholarships?\b/i,
    label: 'Guaranteed scholarship promise',
  },
  {
    pattern: /\bscholarships?\s+(?:are\s+|is\s+)?guarantee[sd]?\b/i,
    label: 'Guaranteed scholarship promise',
  },
  {
    pattern: /\bguarantee[sd]?\s+(?:a\s+)?(?:job|employment|placement|career|internship)\b/i,
    label: 'Guaranteed employment promise',
  },
  {
    pattern: /\b(?:job|employment|placement)\s+(?:is\s+)?guarantee[sd]?\b/i,
    label: 'Guaranteed employment promise',
  },
  {
    pattern: /\bguarantee[sd]?\s+(?:a\s+)?(?:salary|income|pay|wage|raise|roi|earnings)\b/i,
    label: 'Guaranteed salary promise',
  },
  {
    pattern: /\b(?:salary|income)\s+(?:is\s+)?guarantee[sd]?\b/i,
    label: 'Guaranteed salary promise',
  },
  {
    pattern: /\bguarantee[sd]?\s+(?:academic\s+)?(?:outcomes?|grades?|success|graduation|pass(?:ing)?)\b/i,
    label: 'Guaranteed academic outcome promise',
  },
  {
    pattern: /\bpromise[sd]?\s+(?:admission|scholarship|job|employment|salary|academic\s+outcome)s?\b/i,
    label: 'Prohibited outcome promise',
  },
  {
    pattern: /\bassured\s+(?:admission|placement|employment|scholarship|salary)\b/i,
    label: 'Assured outcome promise',
  },
];

export const AUDIT_ACTIONS = {
  CAMPAIGN_CREATED: 'CAMPAIGN_CREATED',
  BRIEF_UPDATED: 'BRIEF_UPDATED',
  CAMPAIGN_DELETED: 'CAMPAIGN_DELETED',
  RECOMMENDATIONS_GENERATED: 'RECOMMENDATIONS_GENERATED',
  RECOMMENDATIONS_UPDATED: 'RECOMMENDATIONS_UPDATED',
  PLAN_APPROVED: 'PLAN_APPROVED',
  ASSETS_GENERATED: 'ASSETS_GENERATED',
  ASSET_EDITED: 'ASSET_EDITED',
  ASSET_REGENERATED: 'ASSET_REGENERATED',
  ASSET_APPROVED: 'ASSET_APPROVED',
  ASSET_REJECTED: 'ASSET_REJECTED',
  COMPLIANCE_CHECKED: 'COMPLIANCE_CHECKED',
  CAMPAIGN_LAUNCHED: 'CAMPAIGN_LAUNCHED',
  USER_LOGIN: 'USER_LOGIN',
  USER_REGISTERED: 'USER_REGISTERED',
};
