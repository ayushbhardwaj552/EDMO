import { Router } from 'express';
import {
  getOverviewAnalytics,
  getCampaignAnalytics,
} from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticate, authorize(ROLES.MARKETING));

router.get('/overview', getOverviewAnalytics);
router.get('/campaigns', getCampaignAnalytics);

export default router;
