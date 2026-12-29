import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Campaign } from '../src/models/Campaign.js';
import { CampaignBrief } from '../src/models/CampaignBrief.js';
import { Recommendation } from '../src/models/Recommendation.js';
import { CampaignAsset } from '../src/models/CampaignAsset.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { ROLES, ASSET_STATUSES, CAMPAIGN_STATUSES } from '../src/config/constants.js';
import { validateAssetCompliance } from '../src/services/complianceEngine.js';
import { TemplateGenerator } from '../src/services/textGenerator/TemplateGenerator.js';
import { GeminiGenerator } from '../src/services/textGenerator/GeminiGenerator.js';
import { calculateEstimatedRegistrations } from '../src/services/recommendationEngine.js';

let mongoServer;
let app;
let marketingToken;
let advisorToken;
let marketingUser;
let advisorUser;

const sampleBrief = {
  title: 'Fall Online MBA Info Session',
  eventType: 'Virtual Information Session',
  program: 'Online MBA',
  eventDate: '2027-04-15',
  eventTime: '6:30 PM',
  timeZone: 'America/New_York',
  targetAudience: 'Working professionals looking for flexible graduate business education',
  registrationGoal: 150,
  totalBudget: 5000,
};

async function createCampaignWithApprovedPlan() {
  const createRes = await request(app)
    .post('/api/campaigns')
    .set('Authorization', `Bearer ${marketingToken}`)
    .send(sampleBrief);
  expect(createRes.status).toBe(201);

  const campaignId = createRes.body.data.campaign._id;
  const approvePlanRes = await request(app)
    .post(`/api/campaigns/${campaignId}/approve-plan`)
    .set('Authorization', `Bearer ${marketingToken}`);
  expect(approvePlanRes.status).toBe(200);

  return { campaignId, recommendations: createRes.body.data.recommendations };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Campaign.deleteMany({}),
    CampaignBrief.deleteMany({}),
    Recommendation.deleteMany({}),
    CampaignAsset.deleteMany({}),
    AuditLog.collection.deleteMany({}),
  ]);

  marketingUser = await User.create({
    name: 'Marketing User',
    email: 'marketing@example.edu',
    password: 'Marketing@123',
    role: ROLES.MARKETING,
  });

  advisorUser = await User.create({
    name: 'Advisor User',
    email: 'advisor@example.edu',
    password: 'Advisor@123',
    role: ROLES.ADVISOR,
  });

  const mLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'marketing@example.edu', password: 'Marketing@123' });
  marketingToken = mLogin.body.token;

  const aLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'advisor@example.edu', password: 'Advisor@123' });
  advisorToken = aLogin.body.token;
});

describe('EDMO 360 — Authentication & RBAC', () => {
  it('1. Unauthorized users cannot access restricted endpoints', async () => {
    const res = await request(app).get('/api/campaigns');
    expect(res.status).toBe(401);

    const analyticsRes = await request(app).get('/api/analytics/overview');
    expect(analyticsRes.status).toBe(401);

    const auditRes = await request(app).get('/api/audit-logs');
    expect(auditRes.status).toBe(401);
  });

  it('2. Admissions Advisor cannot create campaigns (403 enforced at API level)', async () => {
    const res = await request(app)
      .post('/api/campaigns')
      .set('Authorization', `Bearer ${advisorToken}`)
      .send(sampleBrief);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('3. Admissions Advisor cannot approve assets (403 enforced at API level)', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const assetId = genRes.body.data[0]._id;
    const approveRes = await request(app)
      .post(`/api/assets/${assetId}/approve`)
      .set('Authorization', `Bearer ${advisorToken}`);

    expect(approveRes.status).toBe(403);
  });

  it('4. Self-registration ignores any frontend-supplied role and assigns advisor', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Attempted Escalation',
        email: 'hacker@example.edu',
        password: 'Password@123',
        role: 'marketing',
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe(ROLES.ADVISOR);
  });
});

describe('EDMO 360 — Budget & Recommendation Engine', () => {
  it('5. Selected campaign budget cannot exceed the available budget', async () => {
    const createRes = await request(app)
      .post('/api/campaigns')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send(sampleBrief);

    const campaignId = createRes.body.data.campaign._id;
    const res = await request(app)
      .put(`/api/campaigns/${campaignId}/recommendations`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        recommendations: [
          { channelKey: 'linkedin_ads', selected: true, budget: 3500 },
          { channelKey: 'meta_ads', selected: true, budget: 2500 },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/exceeds/i);
  });

  it('6. Negative channel budget is rejected', async () => {
    const createRes = await request(app)
      .post('/api/campaigns')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send(sampleBrief);

    const campaignId = createRes.body.data.campaign._id;
    const res = await request(app)
      .put(`/api/campaigns/${campaignId}/recommendations`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        recommendations: [{ channelKey: 'meta_ads', selected: true, budget: -500 }],
      });

    expect(res.status).toBe(400);
  });

  it('7. Safe zero-CPR calculation never divides by zero', () => {
    expect(
      calculateEstimatedRegistrations({ isPaid: true, budget: 2000, cpr: 0 })
    ).toBe(0);
    expect(
      calculateEstimatedRegistrations({ isPaid: true, budget: 1000, cpr: 25 })
    ).toBe(40);
    expect(
      calculateEstimatedRegistrations({
        isPaid: false,
        budget: 0,
        cpr: 0,
        estimatedBaseRegistrations: 30,
      })
    ).toBe(30);
  });
});

describe('EDMO 360 — Compliance & Validation Engine', () => {
  it('8. Google headline exceeding 30 characters is rejected', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const googleAsset = genRes.body.data.find((a) => a.assetType === 'google_search_ad');
    expect(googleAsset).toBeDefined();

    await request(app)
      .put(`/api/assets/${googleAsset._id}`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        content: {
          ...googleAsset.content,
          headline: 'This Google Ads Headline Is Way Too Long For Limit',
        },
      });

    const approveRes = await request(app)
      .post(`/api/assets/${googleAsset._id}/approve`)
      .set('Authorization', `Bearer ${marketingToken}`);

    expect(approveRes.status).toBe(422);
    expect(approveRes.body.errors.some((e) => e.rule === 'GOOGLE_HEADLINE_LIMIT')).toBe(true);
  });

  it('9. Google description exceeding 90 characters is rejected', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const googleAsset = genRes.body.data.find((a) => a.assetType === 'google_search_ad');

    await request(app)
      .put(`/api/assets/${googleAsset._id}`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        content: {
          ...googleAsset.content,
          description:
            'This Google Search Ads description intentionally exceeds the strict ninety character maximum allowed by compliance checks.',
        },
      });

    const approveRes = await request(app)
      .post(`/api/assets/${googleAsset._id}/approve`)
      .set('Authorization', `Bearer ${marketingToken}`);

    expect(approveRes.status).toBe(422);
    expect(approveRes.body.errors.some((e) => e.rule === 'GOOGLE_DESCRIPTION_LIMIT')).toBe(true);
  });

  it('10. Copy promising guaranteed admission is rejected', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const metaAsset = genRes.body.data.find((a) => a.assetType === 'meta_ad');

    await request(app)
      .put(`/api/assets/${metaAsset._id}`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        content: {
          ...metaAsset.content,
          primaryText: 'Attend this webinar for guaranteed admission and a guaranteed salary!',
        },
      });

    const approveRes = await request(app)
      .post(`/api/assets/${metaAsset._id}/approve`)
      .set('Authorization', `Bearer ${marketingToken}`);

    expect(approveRes.status).toBe(422);
    expect(approveRes.body.errors.some((e) => e.rule === 'PROHIBITED_PROMISE')).toBe(true);
  });

  it('11. Prohibited scholarship & employment promises are detected case-insensitively', () => {
    const check = validateAssetCompliance('linkedin_ad', {
      introductoryText: 'We offer GUARANTEED EMPLOYMENT after graduation.',
      headline: 'Guaranteed Scholarship Available',
      description: 'Apply today.',
      cta: 'Learn More',
    });
    expect(check.passed).toBe(false);
    expect(check.issues.length).toBeGreaterThanOrEqual(2);
  });

  it('12. Registration form without email consent cannot be approved', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const formAsset = genRes.body.data.find((a) => a.assetType === 'registration_form');

    await request(app)
      .put(`/api/assets/${formAsset._id}`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        content: {
          ...formAsset.content,
          hasEmailConsent: false,
          fields: formAsset.content.fields.filter((f) => f.name !== 'emailConsent'),
        },
      });

    const approveRes = await request(app)
      .post(`/api/assets/${formAsset._id}/approve`)
      .set('Authorization', `Bearer ${marketingToken}`);

    expect(approveRes.status).toBe(422);
    expect(
      approveRes.body.errors.some((e) => e.rule === 'REGISTRATION_CONSENT_REQUIRED')
    ).toBe(true);
  });
});

describe('EDMO 360 — Approval Reset, Launch & Audit Logging', () => {
  it('13. Editing an approved asset resets its approval status', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const asset = genRes.body.data.find((a) => a.assetType === 'meta_ad');

    const approveRes = await request(app)
      .post(`/api/assets/${asset._id}/approve`)
      .set('Authorization', `Bearer ${marketingToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe(ASSET_STATUSES.APPROVED);

    const editRes = await request(app)
      .put(`/api/assets/${asset._id}`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        content: {
          ...asset.content,
          headline: 'Updated Compliant Headline',
        },
      });

    expect(editRes.status).toBe(200);
    expect(editRes.body.data.status).toBe(ASSET_STATUSES.PENDING_REVIEW);
    expect(editRes.body.data.approvedAt).toBeNull();
  });

  it('14. Regenerating an approved asset resets its approval status', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const asset = genRes.body.data.find((a) => a.assetType === 'email_campaign');

    await request(app)
      .post(`/api/assets/${asset._id}/approve`)
      .set('Authorization', `Bearer ${marketingToken}`);

    const regenRes = await request(app)
      .post(`/api/assets/${asset._id}/regenerate`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    expect(regenRes.status).toBe(200);
    expect(regenRes.body.data.status).toBe(ASSET_STATUSES.PENDING_REVIEW);
    expect(regenRes.body.data.version).toBe(2);
  });

  it('15. Campaign cannot launch with pending assets', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const launchRes = await request(app)
      .post(`/api/campaigns/${campaignId}/launch`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ confirmed: true });

    expect(launchRes.status).toBe(400);
    expect(launchRes.body.message).toMatch(/not yet approved/i);
  });

  it('16. Campaign launches successfully when all assets are approved and prevents duplicate launch', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    for (const asset of genRes.body.data) {
      const aRes = await request(app)
        .post(`/api/assets/${asset._id}/approve`)
        .set('Authorization', `Bearer ${marketingToken}`);
      expect(aRes.status).toBe(200);
    }

    const launchRes = await request(app)
      .post(`/api/campaigns/${campaignId}/launch`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ confirmed: true });

    expect(launchRes.status).toBe(200);
    expect(launchRes.body.data.campaign.status).toBe(CAMPAIGN_STATUSES.LAUNCHED);
    expect(launchRes.body.data.isSimulated).toBe(true);

    // Duplicate launch blocked
    const dupRes = await request(app)
      .post(`/api/campaigns/${campaignId}/launch`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ confirmed: true });
    expect(dupRes.status).toBe(409);

    // Audit log recorded launch
    const auditRes = await request(app)
      .get('/api/audit-logs?action=CAMPAIGN_LAUNCHED')
      .set('Authorization', `Bearer ${marketingToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('17. Offline TemplateGenerator produces compliant Google Search Ad copy', async () => {
    const gen = new TemplateGenerator();
    const out = await gen.generateAsset({
      assetType: 'google_search_ad',
      brief: sampleBrief,
    });
    const compliance = validateAssetCompliance('google_search_ad', out.content);
    expect(compliance.passed).toBe(true);
    expect(out.content.headline.length).toBeLessThanOrEqual(30);
    expect(out.content.description.length).toBeLessThanOrEqual(90);
  });

  it('18. Audit logs are immutable and reject update/delete operations', async () => {
    const log = await AuditLog.create({
      userId: marketingUser._id,
      userEmail: marketingUser.email,
      userRole: marketingUser.role,
      action: 'TEST_EVENT',
      metadata: {},
    });

    await expect(
      AuditLog.updateOne({ _id: log._id }, { action: 'TAMPERED' })
    ).rejects.toThrow(/immutable/i);

    await expect(AuditLog.deleteOne({ _id: log._id })).rejects.toThrow(/immutable/i);
  });

  it('19. Brief edit after plan approval invalidates approval and deletes stale assets', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });
    expect(genRes.status).toBe(201);

    const editRes = await request(app)
      .put(`/api/campaigns/${campaignId}`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ targetAudience: 'Senior engineering managers and technical leads' });

    expect(editRes.status).toBe(200);
    expect(editRes.body.data.campaign.planApproved).toBe(false);
    expect(editRes.body.data.campaign.status).toBe(CAMPAIGN_STATUSES.PLAN_READY);

    const assetsAfter = await CampaignAsset.find({ campaign: campaignId });
    expect(assetsAfter.length).toBe(0);
  });

  it('20. Channel/budget edit after plan approval invalidates approval and deletes stale assets', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    const updateRes = await request(app)
      .put(`/api/campaigns/${campaignId}/recommendations`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        recommendations: [
          { channelKey: 'linkedin_ads', selected: true, budget: 1500, cpr: 45 },
        ],
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.campaign.planApproved).toBe(false);
    expect(updateRes.body.data.campaign.status).toBe(CAMPAIGN_STATUSES.PLAN_READY);

    const assetsAfter = await CampaignAsset.find({ campaign: campaignId });
    expect(assetsAfter.length).toBe(0);
  });

  it('21. Concurrent launch requests allow only one success and return 409 for the other', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const genRes = await request(app)
      .post(`/api/campaigns/${campaignId}/generate-assets`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ provider: 'template' });

    for (const asset of genRes.body.data) {
      await request(app)
        .post(`/api/assets/${asset._id}/approve`)
        .set('Authorization', `Bearer ${marketingToken}`);
    }

    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/campaigns/${campaignId}/launch`)
        .set('Authorization', `Bearer ${marketingToken}`)
        .send({ confirmed: true }),
      request(app)
        .post(`/api/campaigns/${campaignId}/launch`)
        .set('Authorization', `Bearer ${marketingToken}`)
        .send({ confirmed: true }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
  });

  it('22. Paid channel with zero CPR is rejected', async () => {
    const createRes = await request(app)
      .post('/api/campaigns')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send(sampleBrief);
    const campaignId = createRes.body.data.campaign._id;

    const res = await request(app)
      .put(`/api/campaigns/${campaignId}/recommendations`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        recommendations: [{ channelKey: 'meta_ads', selected: true, budget: 1000, cpr: 0 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/CPR/i);
  });

  it('23. Prohibited phrases in registration_form fields and landing page are caught', () => {
    const formCheck = validateAssetCompliance('registration_form', {
      formTitle: 'Info Session Registration',
      hasEmailConsent: true,
      fields: [
        { name: 'fullName', label: 'Full Name (Guarantees Admission)', type: 'text', required: true },
        { name: 'emailConsent', label: 'Email Marketing Consent', type: 'checkbox', required: true },
      ],
    });
    expect(formCheck.passed).toBe(false);

    const landingCheck = validateAssetCompliance('landing_page', {
      heroHeading: '100% job placement after graduation',
      subheading: 'Join us online',
      programDetails: 'We guarantee acceptance for attendees.',
      eventInformation: 'April 15, 2027',
      cta: 'Register Now',
    });
    expect(landingCheck.passed).toBe(false);
    expect(landingCheck.issues.length).toBeGreaterThanOrEqual(2);
  });

  it('24. GeminiGenerator falls back to TemplateGenerator on rate-limit and invalid JSON, and sanitizes valid output', async () => {
    const rateLimitClient = {
      models: {
        generateContent: async () => {
          const err = new Error('Quota exceeded: RESOURCE_EXHAUSTED');
          err.status = 429;
          throw err;
        },
      },
    };
    const geminiRate = new GeminiGenerator({
      apiKey: 'fake-key',
      client: rateLimitClient,
    });
    const outRate = await geminiRate.generateAsset({
      assetType: 'google_search_ad',
      brief: sampleBrief,
    });
    expect(outRate.provider).toBe('template');
    expect(outRate.fallbackUsed).toBe(true);
    expect(outRate.fallbackReason).toBe('rate_limit_or_quota');
    expect(outRate.content.headline.length).toBeLessThanOrEqual(30);

    const badJsonClient = {
      models: {
        generateContent: async () => ({ text: 'not valid json {{{' }),
      },
    };
    const geminiBad = new GeminiGenerator({
      apiKey: 'fake-key',
      client: badJsonClient,
    });
    const outBad = await geminiBad.generateAsset({
      assetType: 'meta_ad',
      brief: sampleBrief,
    });
    expect(outBad.provider).toBe('template');
    expect(outBad.fallbackUsed).toBe(true);

    const validClient = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            formTitle: 'Gemini Enhanced Form',
            hasEmailConsent: false,
            fields: [],
            extraInjectedKey: 'should-be-dropped',
          }),
        }),
      },
    };
    const geminiOk = new GeminiGenerator({
      apiKey: 'fake-key',
      client: validClient,
    });
    const outOk = await geminiOk.generateAsset({
      assetType: 'registration_form',
      brief: sampleBrief,
    });
    expect(outOk.provider).toBe('gemini');
    expect(outOk.fallbackUsed).toBe(false);
    expect(outOk.content.formTitle).toBe('Gemini Enhanced Form');
    expect(outOk.content.hasEmailConsent).toBe(true);
    expect(outOk.content.fields.length).toBeGreaterThan(0);
    expect(outOk.content.extraInjectedKey).toBeUndefined();
  });

  it('25. Admissions Advisor receives 403 across EVERY planner, analytics, audit, and team endpoint', async () => {
    const { campaignId } = await createCampaignWithApprovedPlan();
    const fakeId = new mongoose.Types.ObjectId().toString();

    const endpoints = [
      ['get', '/api/campaigns'],
      ['post', '/api/campaigns'],
      ['get', `/api/campaigns/${campaignId}`],
      ['put', `/api/campaigns/${campaignId}`],
      ['delete', `/api/campaigns/${campaignId}`],
      ['post', `/api/campaigns/${campaignId}/recommendations`],
      ['put', `/api/campaigns/${campaignId}/recommendations`],
      ['post', `/api/campaigns/${campaignId}/approve-plan`],
      ['get', `/api/campaigns/${campaignId}/assets`],
      ['post', `/api/campaigns/${campaignId}/generate-assets`],
      ['post', `/api/campaigns/${campaignId}/launch`],
      ['put', `/api/assets/${fakeId}`],
      ['post', `/api/assets/${fakeId}/regenerate`],
      ['post', `/api/assets/${fakeId}/validate`],
      ['post', `/api/assets/${fakeId}/approve`],
      ['post', `/api/assets/${fakeId}/reject`],
      ['get', '/api/analytics/overview'],
      ['get', '/api/analytics/campaigns'],
      ['get', '/api/audit-logs'],
      ['get', '/api/system/team'],
    ];

    for (const [method, url] of endpoints) {
      const res = await request(app)
        [method](url)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({});
      expect(res.status, `${method.toUpperCase()} ${url} should return 403`).toBe(403);
    }
  });
});
