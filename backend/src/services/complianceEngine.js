import {
  GOOGLE_HEADLINE_MAX,
  GOOGLE_DESCRIPTION_MAX,
  PROHIBITED_PHRASES,
} from '../config/constants.js';

const REQUIRED_FIELDS_BY_TYPE = {
  meta_ad: ['primaryText', 'headline', 'description', 'cta'],
  linkedin_ad: ['introductoryText', 'headline', 'description', 'cta'],
  google_search_ad: ['headline', 'description', 'displayUrl', 'finalUrl'],
  retargeting: ['primaryText', 'headline', 'description', 'cta'],
  organic_social: ['caption', 'cta'],
  email_campaign: ['subject', 'previewText', 'body', 'cta'],
  landing_page: ['heroHeading', 'subheading', 'programDetails', 'eventInformation', 'cta'],
  registration_form: ['formTitle', 'fields'],
};

function scanProhibitedPhrases(value, fieldPath, issues) {
  if (typeof value === 'string') {
    for (const rule of PROHIBITED_PHRASES) {
      if (rule.pattern.test(value)) {
        issues.push({
          rule: 'PROHIBITED_PROMISE',
          field: fieldPath,
          message: `Prohibited claim detected (${rule.label}). Remove absolute guarantees from admissions copy.`,
          severity: 'error',
        });
      }
    }
  } else if (Array.isArray(value)) {
    value.forEach((item, idx) => scanProhibitedPhrases(item, `${fieldPath}[${idx}]`, issues));
  } else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([k, v]) => {
      if (['name', 'type', 'required'].includes(k)) return;
      scanProhibitedPhrases(v, fieldPath ? `${fieldPath}.${k}` : k, issues);
    });
  }
}

/**
 * Reusable server-side compliance and validation engine.
 * Checks:
 * 1. Asset completeness (required fields populated)
 * 2. Google Search Ads strict character limits (30 headline / 90 description)
 * 3. Prohibited outcome/admission/scholarship/employment/salary promises
 * 4. Registration form mandatory email marketing consent field
 */
export function validateAssetCompliance(assetType, content) {
  const issues = [];

  if (!content || typeof content !== 'object') {
    return {
      passed: false,
      issues: [
        {
          rule: 'ASSET_COMPLETENESS',
          field: 'content',
          message: 'Asset content must be a non-empty object.',
          severity: 'error',
        },
      ],
    };
  }

  // Check 4: Required fields completeness
  const requiredFields = REQUIRED_FIELDS_BY_TYPE[assetType] || [];
  for (const field of requiredFields) {
    const val = content[field];
    const isMissing =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim().length === 0) ||
      (Array.isArray(val) && val.length === 0);

    if (isMissing) {
      issues.push({
        rule: 'ASSET_COMPLETENESS',
        field,
        message: `Required field "${field}" must be populated before approval.`,
        severity: 'error',
      });
    }
  }

  // Check 1: Google Search Ads character limits
  if (assetType === 'google_search_ad') {
    const headline = String(content.headline || '');
    const description = String(content.description || '');

    if (headline.length > GOOGLE_HEADLINE_MAX) {
      issues.push({
        rule: 'GOOGLE_HEADLINE_LIMIT',
        field: 'headline',
        message: `Google Ads headline exceeds ${GOOGLE_HEADLINE_MAX} characters (${headline.length}/${GOOGLE_HEADLINE_MAX}).`,
        severity: 'error',
      });
    }

    if (description.length > GOOGLE_DESCRIPTION_MAX) {
      issues.push({
        rule: 'GOOGLE_DESCRIPTION_LIMIT',
        field: 'description',
        message: `Google Ads description exceeds ${GOOGLE_DESCRIPTION_MAX} characters (${description.length}/${GOOGLE_DESCRIPTION_MAX}).`,
        severity: 'error',
      });
    }
  }

  // Check 2: Prohibited promises across all text fields
  scanProhibitedPhrases(content, '', issues);

  // Check 3: Registration form email marketing consent
  if (assetType === 'registration_form') {
    const fields = Array.isArray(content.fields) ? content.fields : [];
    const hasConsentField = fields.some((f) => {
      if (!f || typeof f !== 'object') return false;
      const name = String(f.name || '').toLowerCase();
      const label = String(f.label || '').toLowerCase();
      return (
        (f.type === 'checkbox' || name.includes('consent')) &&
        (name.includes('email') || name.includes('consent') || label.includes('consent'))
      );
    });

    if (content.hasEmailConsent === false || !hasConsentField) {
      issues.push({
        rule: 'REGISTRATION_CONSENT_REQUIRED',
        field: 'fields.emailConsent',
        message: 'Registration form must include an active email marketing consent checkbox.',
        severity: 'error',
      });
    }
  }

  return {
    passed: issues.length === 0,
    issues,
  };
}
