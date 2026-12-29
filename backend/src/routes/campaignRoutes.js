import { Router } from 'express';
import {
  createCampaign,
  listCampaigns,
  getCampaignById,
  updateCampaign,
  deleteCampaign,
  generateRecommendations,
  updateRecommendations,
  approvePlan,
} from '../controllers/campaignController.js';
import {
  listCampaignAssets,
  generateCampaignAssets,
} from '../controllers/assetController.js';
import { launchCampaign } from '../controllers/launchController.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  createCampaignSchema,
  updateCampaignSchema,
  updateRecommendationsSchema,
  generateAssetsSchema,
  launchCampaignSchema,
} from '../validators/schemas.js';
import { ROLES } from '../config/constants.js';

const router = Router();

// All campaign routes require authentication AND Marketing role
router.use(authenticate, authorize(ROLES.MARKETING));

router.post('/', validate(createCampaignSchema), createCampaign);
router.get('/', listCampaigns);
router.get('/:id', getCampaignById);
router.put('/:id', validate(updateCampaignSchema), updateCampaign);
router.delete('/:id', deleteCampaign);

router.post('/:id/recommendations', generateRecommendations);
router.put(
  '/:id/recommendations',
  validate(updateRecommendationsSchema),
  updateRecommendations
);
router.post('/:id/approve-plan', approvePlan);

router.get('/:id/assets', listCampaignAssets);
router.post(
  '/:id/generate-assets',
  validate(generateAssetsSchema),
  generateCampaignAssets
);

router.post('/:id/launch', validate(launchCampaignSchema), launchCampaign);

export default router;
