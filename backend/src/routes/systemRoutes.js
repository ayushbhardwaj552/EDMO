import { Router } from 'express';
import { listTeamMembers, getSystemSettings } from '../controllers/teamController.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticate);

router.get('/team', authorize(ROLES.MARKETING), listTeamMembers);
router.get('/settings', getSystemSettings);

export default router;
