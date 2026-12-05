import { matchedData } from 'express-validator';
import { getInterventionAnalytics, getOutcomes, getOverview, simulateAttendanceGain } from '../services/analyticsService.js';
import { sendSuccess } from '../utils/response.js';

export async function overview(req, res, next) {
  try {
    const data = await getOverview({ currentUser: req.user, query: matchedData(req) });
    sendSuccess(req, res, { data, message: 'analytics overview' });
  } catch (error) {
    next(error);
  }
}

export async function attendanceSimulation(req, res, next) {
  try {
    const data = await simulateAttendanceGain({ currentUser: req.user, query: matchedData(req) });
    sendSuccess(req, res, { data, message: 'attendance simulation' });
  } catch (error) {
    next(error);
  }
}

export async function outcomes(req, res) {
  const data = await getOutcomes({ currentUser: req.user, query: matchedData(req) });
  sendSuccess(req, res, { data, message: 'analytics outcomes' });
}

export async function interventionAnalytics(req, res) {
  const data = await getInterventionAnalytics({ currentUser: req.user, query: matchedData(req) });
  sendSuccess(req, res, { data, message: 'analytics interventions' });
}
