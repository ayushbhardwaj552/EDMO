import { z } from 'zod';
import { EVENT_TYPES, PROGRAMS } from '../config/constants.js';

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Please provide a valid email address.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(100),
  title: z.string().trim().max(120).optional(),
  department: z.string().trim().max(120).optional(),
});

export const createCampaignSchema = z.object({
  title: z.string().trim().min(3, 'Campaign title must be at least 3 characters.').max(160),
  eventType: z.enum(EVENT_TYPES, {
    errorMap: () => ({ message: 'Please select a valid event type.' }),
  }),
  program: z.enum(PROGRAMS, {
    errorMap: () => ({ message: 'Please select a valid academic program.' }),
  }),
  eventDate: z
    .string()
    .min(1, 'Event date is required.')
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Please provide a valid event date.',
    }),
  eventTime: z.string().trim().min(1, 'Event time is required.'),
  timeZone: z.string().trim().min(1, 'Time zone is required.').default('America/New_York'),
  targetAudience: z
    .string()
    .trim()
    .min(5, 'Please describe the target audience (at least 5 characters).')
    .max(600),
  registrationGoal: z.coerce
    .number()
    .int('Registration goal must be a whole number.')
    .positive('Registration goal must be greater than zero.'),
  totalBudget: z.coerce
    .number()
    .positive('Total paid advertising budget must be greater than zero.'),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const updateCampaignSchema = createCampaignSchema.partial();

export const updateRecommendationsSchema = z.object({
  recommendations: z
    .array(
      z.object({
        channelKey: z.string().trim().min(1),
        selected: z.boolean(),
        budget: z.coerce
          .number()
          .min(0, 'Channel budget cannot be negative.'),
        cpr: z.coerce
          .number()
          .min(0, 'Cost per registration cannot be negative.')
          .optional(),
      })
    )
    .min(1, 'At least one recommendation item is required.'),
});

export const updateAssetSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  content: z.record(z.any()),
});

export const rejectAssetSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a brief rejection reason.')
    .max(500),
});

export const generateAssetsSchema = z.object({
  provider: z.enum(['auto', 'template', 'openrouter']).optional().default('auto'),
});

export const launchCampaignSchema = z.object({
  confirmed: z.literal(true, {
    errorMap: () => ({ message: 'Explicit launch confirmation is required.' }),
  }),
});
