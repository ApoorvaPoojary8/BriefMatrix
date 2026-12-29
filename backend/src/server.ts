import cors from 'cors';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { isGeminiConfigured } from './config/gemini';
import analysisRoutes from './routes/analysisRoutes';
import { AppError, type ApiErrorResponse } from './types/analysis';

dotenv.config();

const DEFAULT_PORT = 5000;

/**
 * Builds and configures the Express application without starting the HTTP listener.
 * Exported so integration tests and the teammate's combined server can reuse it cleanly.
 */
export function createApp(): express.Express {
  const app = express();

  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  app.use(
    cors(
      corsOrigin
        ? {
            origin: corsOrigin.split(',').map((origin) => origin.trim()),
          }
        : undefined
    )
  );

  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'briefready-analysis-module',
      geminiConfigured: isGeminiConfigured(),
    });
  });

  // AI Analysis module endpoints:
  // POST /api/projects/:id/analyze
  // GET  /api/projects/:id/analysis
  app.use('/api/projects', analysisRoutes);

  // NOTE FOR TEAMMATE: Mount projectRoutes and briefRoutes here once ready.

  app.use((_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', 'Requested API endpoint does not exist.'));
  });

  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response<ApiErrorResponse>,
      _next: NextFunction
    ) => {
      if (err instanceof AppError) {
        res.status(err.statusCode).json({
          success: false,
          error: {
            code: err.code,
            message: err.message,
            ...(err.details !== undefined ? { details: err.details } : {}),
          },
        });
        return;
      }

      // Handle invalid JSON body sent by the client.
      if (
        err instanceof SyntaxError &&
        'status' in err &&
        (err as { status?: number }).status === 400
      ) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_JSON',
            message: 'Request body contains malformed JSON.',
          },
        });
        return;
      }

      const isProduction = process.env.NODE_ENV === 'production';
      if (!isProduction) {
        console.error('[BriefReady Server Error]', err);
      }

      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected server error occurred.',
        },
      });
    }
  );

  return app;
}

if (require.main === module) {
  const port = Number.parseInt(process.env.PORT || '', 10) || DEFAULT_PORT;
  const app = createApp();

  // NOTE FOR TEAMMATE: Connect to MongoDB Atlas here and pass a Mongoose-backed
  // AnalysisRepository into `analysisService.setRepository(mongoRepo)`.

  app.listen(port, () => {
    console.log(`BriefReady AI Analysis server listening on http://localhost:${port}`);
    console.log(`Gemini API configured: ${isGeminiConfigured() ? 'yes' : 'no'}`);
  });
}
