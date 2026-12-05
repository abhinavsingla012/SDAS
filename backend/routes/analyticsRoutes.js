import express from 'express';
import { attendanceSimulation, interventionAnalytics, outcomes, overview } from '../controllers/analyticsController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { analyticsScopeValidator, attendanceSimulationValidator } from '../validators/analyticsValidators.js';

const router = express.Router();

router.use(protect);

router.get('/interventions', analyticsScopeValidator, validateRequest, interventionAnalytics);
router.get('/outcomes', analyticsScopeValidator, validateRequest, outcomes);
router.get('/overview', analyticsScopeValidator, validateRequest, overview);
router.get('/attendance-simulation', attendanceSimulationValidator, validateRequest, attendanceSimulation);

export default router;
