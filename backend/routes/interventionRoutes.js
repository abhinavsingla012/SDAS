import express from 'express';
import {
  getInterventions,
  postIntervention,
  postBulkInterventions,
  removeIntervention,
} from '../controllers/interventionController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createInterventionValidator,
  bulkInterventionValidator,
  interventionIdParamValidator,
  listInterventionsValidator,
} from '../validators/interventionValidators.js';

const router = express.Router();

router.use(protect);

router.get('/', listInterventionsValidator, validateRequest, getInterventions);
router.post('/', createInterventionValidator, validateRequest, postIntervention);
router.delete('/:id', interventionIdParamValidator, validateRequest, removeIntervention);

router.post('/bulk', bulkInterventionValidator, validateRequest, postBulkInterventions);

export default router;
