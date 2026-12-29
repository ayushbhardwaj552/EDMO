import { Router } from 'express';
import {
  updateAsset,
  regenerateAsset,
  validateAsset,
  approveAsset,
  rejectAsset,
} from '../controllers/assetController.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { updateAssetSchema, rejectAssetSchema } from '../validators/schemas.js';
import { ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticate, authorize(ROLES.MARKETING));

router.put('/:id', validate(updateAssetSchema), updateAsset);
router.post('/:id/regenerate', regenerateAsset);
router.post('/:id/validate', validateAsset);
router.post('/:id/approve', approveAsset);
router.post('/:id/reject', validate(rejectAssetSchema), rejectAsset);

export default router;
