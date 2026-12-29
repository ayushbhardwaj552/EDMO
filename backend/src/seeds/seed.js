import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Campaign } from '../models/Campaign.js';
import { CampaignBrief } from '../models/CampaignBrief.js';
import { Recommendation } from '../models/Recommendation.js';
import { CampaignAsset } from '../models/CampaignAsset.js';
import { AuditLog } from '../models/AuditLog.js';
import {
  ASSET_STATUSES,
  AUDIT_ACTIONS,
  CAMPAIGN_STATUSES,
  CHANNEL_CATALOG,
  ROLES,
} from '../config/constants.js';
import { generateChannelRecommendations } from '../services/recommendationEngine.js';
import { TemplateGenerator } from '../services/textGenerator/TemplateGenerator.js';
import { validateAssetCompliance } from '../services/complianceEngine.js';

async function upsertUser({ name, email, password, role, title, department }) {
  let user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    user = await User.create({ name, email: email.toLowerCase(), password, role, title, department });
    console.log(`Seeded user: ${email} (${role})`);
  } else {
    console.log(`User already exists: ${email}`);
  }
  return user;
}

async function seedCampaign({ owner, briefData, targetState }) {
  const existing = await Campaign.findOne({ title: briefData.title });
  if (existing) {
    console.log(`Campaign already exists: ${briefData.title}`);
    return existing;
  }

  const campaign = await Campaign.create({
    title: briefData.title,
    eventType: briefData.eventType,
    program: briefData.program,
    status: CAMPAIGN_STATUSES.PLAN_READY,
    totalBudget: briefData.totalBudget,
    registrationGoal: briefData.registrationGoal,
    createdBy: owner._id,
    isSimulated: true,
  });

  const brief = await CampaignBrief.create({
    campaign: campaign._id,
    ...briefData,
    eventDate: new Date(briefData.eventDate),
  });

  const recInputs = generateChannelRecommendations(brief);
  const recommendations = await Recommendation.insertMany(
    recInputs.map((r) => ({ ...r, campaign: campaign._id }))
  );

  const selectedRecs = recommendations.filter((r) => r.selected);
  campaign.brief = brief._id;
  campaign.selectedBudget = selectedRecs.reduce((s, r) => s + (r.isPaid ? r.budget : 0), 0);
  campaign.estimatedRegistrations = selectedRecs.reduce((s, r) => s + r.estimatedRegistrations, 0);
  campaign.selectedChannels = selectedRecs.map((r) => r.channelKey);
  await campaign.save();

  await AuditLog.create({
    userId: owner._id,
    userEmail: owner.email,
    userRole: owner.role,
    action: AUDIT_ACTIONS.CAMPAIGN_CREATED,
    campaignId: campaign._id,
    metadata: { title: campaign.title, program: campaign.program, seeded: true },
  });

  if (targetState === 'plan_ready') {
    return campaign;
  }

  campaign.planApproved = true;
  campaign.planApprovedAt = new Date();
  campaign.planApprovedBy = owner._id;
  campaign.status = CAMPAIGN_STATUSES.PLAN_APPROVED;
  await campaign.save();

  await AuditLog.create({
    userId: owner._id,
    userEmail: owner.email,
    userRole: owner.role,
    action: AUDIT_ACTIONS.PLAN_APPROVED,
    campaignId: campaign._id,
    metadata: { selectedChannels: campaign.selectedChannels, seeded: true },
  });

  const generator = new TemplateGenerator();
  const queue = selectedRecs.map((rec) => ({
    channelKey: rec.channelKey,
    assetType: CHANNEL_CATALOG[rec.channelKey].assetType,
  }));
  queue.push(
    { channelKey: 'landing_page', assetType: 'landing_page' },
    { channelKey: 'registration_form', assetType: 'registration_form' }
  );

  const createdAssets = [];
  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i];
    const generated = await generator.generateAsset({ assetType: item.assetType, brief });
    const compliance = validateAssetCompliance(item.assetType, generated.content);

    let status = ASSET_STATUSES.PENDING_REVIEW;
    let approvedAt = null;
    let approvedBy = null;
    if (targetState === 'launched' || (targetState === 'in_review' && i < 3)) {
      status = ASSET_STATUSES.APPROVED;
      approvedAt = new Date();
      approvedBy = owner._id;
    }

    const asset = await CampaignAsset.create({
      campaign: campaign._id,
      channelKey: item.channelKey,
      assetType: item.assetType,
      title: generated.title,
      content: generated.content,
      status,
      compliancePassed: compliance.passed,
      complianceIssues: compliance.issues,
      generatorProvider: 'template',
      version: 1,
      approvedAt,
      approvedBy,
      lastEditedBy: owner._id,
    });
    createdAssets.push(asset);
  }

  await AuditLog.create({
    userId: owner._id,
    userEmail: owner.email,
    userRole: owner.role,
    action: AUDIT_ACTIONS.ASSETS_GENERATED,
    campaignId: campaign._id,
    metadata: { count: createdAssets.length, provider: 'template', seeded: true },
  });

  if (targetState === 'in_review') {
    campaign.status = CAMPAIGN_STATUSES.IN_REVIEW;
    await campaign.save();
    return campaign;
  }

  if (targetState === 'launched') {
    campaign.status = CAMPAIGN_STATUSES.LAUNCHED;
    campaign.launchedAt = new Date();
    campaign.launchedBy = owner._id;
    campaign.launchedChannels = selectedRecs.map((rec) => ({
      channelKey: rec.channelKey,
      channelName: rec.channelName,
      budget: rec.isPaid ? rec.budget : 0,
      cpr: rec.isPaid ? rec.cpr : 0,
      estimatedRegistrations: rec.estimatedRegistrations,
      status: 'Simulated Active',
    }));
    await campaign.save();

    await AuditLog.create({
      userId: owner._id,
      userEmail: owner.email,
      userRole: owner.role,
      action: AUDIT_ACTIONS.CAMPAIGN_LAUNCHED,
      campaignId: campaign._id,
      metadata: { simulated: true, seeded: true },
    });
  }

  return campaign;
}

async function runSeed() {
  await connectDB(env.mongoUri);
  console.log('Seeding EDMO 360 database...');

  const marketing = await upsertUser({
    name: 'Elena Rostova',
    email: 'marketing@example.edu',
    password: 'Marketing@123',
    role: ROLES.MARKETING,
    title: 'Director of Enrollment Marketing',
    department: 'Marketing & Growth',
  });

  await upsertUser({
    name: 'Marcus Chen',
    email: 'advisor@example.edu',
    password: 'Advisor@123',
    role: ROLES.ADVISOR,
    title: 'Senior Admissions Advisor',
    department: 'Admissions',
  });

  await seedCampaign({
    owner: marketing,
    targetState: 'launched',
    briefData: {
      title: 'Spring Online MBA Executive Webinar',
      eventType: 'Webinar',
      program: 'Online MBA',
      eventDate: '2027-02-18',
      eventTime: '6:00 PM',
      timeZone: 'America/New_York',
      targetAudience: 'Mid-career professionals with 3-8 years experience seeking flexible leadership credentials',
      registrationGoal: 220,
      totalBudget: 6500,
      notes: 'Simulated flagship graduate enrollment webinar.',
    },
  });

  await seedCampaign({
    owner: marketing,
    targetState: 'in_review',
    briefData: {
      title: 'MS Computer Science Virtual Open House',
      eventType: 'Open House',
      program: 'MS Computer Science',
      eventDate: '2027-03-04',
      eventTime: '5:30 PM',
      timeZone: 'America/Chicago',
      targetAudience: 'Software engineers and CS undergraduates exploring AI, systems, and graduate research',
      registrationGoal: 180,
      totalBudget: 4800,
      notes: 'Pending final creative review before simulated launch.',
    },
  });

  await seedCampaign({
    owner: marketing,
    targetState: 'plan_ready',
    briefData: {
      title: 'Data Science Applied Workshop Series',
      eventType: 'Workshop',
      program: 'Data Science',
      eventDate: '2027-03-22',
      eventTime: '1:00 PM',
      timeZone: 'America/Los_Angeles',
      targetAudience: 'Analysts, STEM graduates, and career switchers interested in applied analytics',
      registrationGoal: 150,
      totalBudget: 3600,
      notes: 'Draft plan ready for channel budget tuning.',
    },
  });

  console.log('EDMO 360 database seeded successfully.');
  await disconnectDB();
}

runSeed().catch(async (err) => {
  console.error('Seed failed:', err);
  await disconnectDB();
  process.exit(1);
});
