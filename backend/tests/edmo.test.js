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
});
