import { Router } from 'express';
import { createAnalysisController } from '../controllers/analysisController';
import {
  validateAnalyzeRequest,
  validateProjectIdParam,
} from '../middleware/validateRequest';
import {
  AnalysisService,
  analysisService as defaultAnalysisService,
} from '../services/analysisService';

/**
 * Creates the Express router for the BriefReady AI Analysis module.
 * Mount at `/api/projects` to expose:
 *   - POST /api/projects/:id/analyze
 *   - GET  /api/projects/:id/analysis
 */
export function createAnalysisRouter(service: AnalysisService = defaultAnalysisService): Router {
  const router = Router();
  const controller = createAnalysisController(service);

  router.post(
    '/:id/analyze',
    validateProjectIdParam,
    validateAnalyzeRequest,
    controller.analyzeProject
  );

  router.get(
    '/:id/analysis',
    validateProjectIdParam,
    controller.getProjectAnalysis
  );

  return router;
}

const analysisRoutes = createAnalysisRouter();

export default analysisRoutes;
