import { Router } from 'express';
import { createBriefController } from '../controllers/briefController';
import {
  validateBriefUpdateRequest,
  validateProjectIdParam,
} from '../middleware/validateRequest';
import { BriefService, briefService as defaultBriefService } from '../services/briefService';

/**
 * Project-scoped brief routes. Mount at `/api/projects` to expose:
 *   - POST /api/projects/:id/brief
 *   - GET  /api/projects/:id/brief
 */
export function createProjectBriefRouter(service: BriefService = defaultBriefService): Router {
  const router = Router();
  const controller = createBriefController(service);

  router.post('/:id/brief', validateProjectIdParam, controller.generateProjectBrief);
  router.get('/:id/brief', validateProjectIdParam, controller.getProjectBrief);

  return router;
}

/**
 * Standalone brief routes. Mount at `/api/briefs` to expose:
 *   - PUT /api/briefs/:id
 */
export function createBriefRouter(service: BriefService = defaultBriefService): Router {
  const router = Router();
  const controller = createBriefController(service);

  router.put('/:id', validateProjectIdParam, validateBriefUpdateRequest, controller.updateBrief);

  return router;
}

export const projectBriefRoutes = createProjectBriefRouter();
const briefRoutes = createBriefRouter();

export default briefRoutes;
