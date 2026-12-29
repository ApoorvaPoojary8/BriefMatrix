import type { NextFunction, Request, Response } from 'express';
import { BriefService, briefService as defaultBriefService } from '../services/briefService';
import type { ApiSuccessResponse } from '../types/analysis';
import type { BriefRecord, UpdateBriefPayload } from '../types/brief';

/**
 * Factory creating brief route handlers bound to the given BriefService instance.
 */
export function createBriefController(service: BriefService = defaultBriefService) {
  /**
   * POST /api/projects/:id/brief
   * Generates (or regenerates) an editable, grounded project brief from the saved analysis.
   */
  const generateProjectBrief = async (
    req: Request<{ id: string }>,
    res: Response<ApiSuccessResponse<BriefRecord>>,
    next: NextFunction
  ): Promise<void> => {
    try {
      const brief = await service.generateBriefForProject(req.params.id);
      res.status(200).json({
        success: true,
        data: brief,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/projects/:id/brief
   * Retrieves the saved brief for the specified project ID.
   */
  const getProjectBrief = async (
    req: Request<{ id: string }>,
    res: Response<ApiSuccessResponse<BriefRecord>>,
    next: NextFunction
  ): Promise<void> => {
    try {
      const brief = await service.getBriefByProjectId(req.params.id);
      res.status(200).json({
        success: true,
        data: brief,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/briefs/:id
   * Updates editable brief fields, checklist items/completion status, and clarification questions.
   */
  const updateBrief = async (
    req: Request<{ id: string }, ApiSuccessResponse<BriefRecord>, UpdateBriefPayload>,
    res: Response<ApiSuccessResponse<BriefRecord>>,
    next: NextFunction
  ): Promise<void> => {
    try {
      const brief = await service.updateBrief(req.params.id, req.body);
      res.status(200).json({
        success: true,
        data: brief,
      });
    } catch (error) {
      next(error);
    }
  };

  return {
    generateProjectBrief,
    getProjectBrief,
    updateBrief,
  };
}

export const { generateProjectBrief, getProjectBrief, updateBrief } = createBriefController();
