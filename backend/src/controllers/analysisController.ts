import type { NextFunction, Request, Response } from 'express';
import {
  AnalysisService,
  analysisService as defaultAnalysisService,
} from '../services/analysisService';
import type {
  AnalysisRecord,
  AnalyzeRequestBody,
  ApiSuccessResponse,
} from '../types/analysis';

/**
 * Factory creating analysis route handlers bound to the given AnalysisService instance.
 * Facilitates dependency injection for tests and future MongoDB integration.
 */
export function createAnalysisController(service: AnalysisService = defaultAnalysisService) {
  /**
   * POST /api/projects/:id/analyze
   * Analyzes a client's original project request and returns structured, evidence-backed JSON.
   */
  const analyzeProject = async (
    req: Request<{ id: string }, ApiSuccessResponse<AnalysisRecord>, AnalyzeRequestBody>,
    res: Response<ApiSuccessResponse<AnalysisRecord>>,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { id } = req.params;
      const { originalRequest } = req.body;

      const analysis = await service.analyzeProjectRequest(id, originalRequest);

      res.status(200).json({
        success: true,
        data: analysis,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/projects/:id/analysis
   * Retrieves the latest saved analysis for the specified project ID.
   */
  const getProjectAnalysis = async (
    req: Request<{ id: string }>,
    res: Response<ApiSuccessResponse<AnalysisRecord>>,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { id } = req.params;
      const analysis = await service.getAnalysisByProjectId(id);

      res.status(200).json({
        success: true,
        data: analysis,
      });
    } catch (error) {
      next(error);
    }
  };

  return {
    analyzeProject,
    getProjectAnalysis,
  };
}

export const { analyzeProject, getProjectAnalysis } = createAnalysisController();
