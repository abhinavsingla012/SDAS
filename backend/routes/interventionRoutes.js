import express from 'express';
import { updateFollowUp } from '../services/followUpService.js';
import { sendSuccess } from '../utils/response.js';
import {
  getInterventions,
  postIntervention,
  postBulkInterventions,
  removeIntervention,
  patchInterventionOutcome,
} from '../controllers/interventionController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createInterventionValidator,
  bulkInterventionValidator,
  interventionIdParamValidator,
  listInterventionsValidator,
  updateFollowUpValidator,
  updateOutcomeValidator,
} from '../validators/interventionValidators.js';

const router = express.Router();

router.use(protect);

router.get('/', listInterventionsValidator, validateRequest, getInterventions);
router.post('/', createInterventionValidator, validateRequest, postIntervention);
router.patch('/:id/follow-up', interventionIdParamValidator, updateFollowUpValidator, validateRequest, async (req, res) => {
  const data = await updateFollowUp(req.user, Number(req.params.id), req.body);
  return sendSuccess(req, res, { data });
});
router.patch('/:id/outcome', interventionIdParamValidator, updateOutcomeValidator, validateRequest, patchInterventionOutcome);
router.delete('/:id', interventionIdParamValidator, validateRequest, removeIntervention);

router.post('/bulk', bulkInterventionValidator, validateRequest, postBulkInterventions);

export default router;
