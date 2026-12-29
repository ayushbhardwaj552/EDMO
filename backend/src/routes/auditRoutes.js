import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditController.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { ROLES } from '../config/constants.js';

const router = Router();

// Immutable read-only audit logs — Marketing only, no PUT/PATCH/DELETE routes exposed
router.use(authenticate, authorize(ROLES.MARKETING));

router.get('/', listAuditLogs);

export default router;
