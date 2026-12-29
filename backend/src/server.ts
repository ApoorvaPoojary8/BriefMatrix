import cors from 'cors';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { isGeminiConfigured } from './config/gemini';
import { connectDatabase } from './config/db';
import { MongoAnalysisRepository } from './repositories/mongoAnalysisRepository';
import { MongoBriefRepository } from './repositories/mongoBriefRepository';
import analysisRoutes from './routes/analysisRoutes';
import briefRoutes, { projectBriefRoutes } from './routes/briefRoutes';
import projectRoutes, { requireProject } from './routes/projectRoutes';
import { analysisService } from './services/analysisService';
import { briefService } from './services/briefService';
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
      service: 'briefready-backend',
      geminiConfigured: isGeminiConfigured(),
    });
  });

  // AI Analysis module endpoints:
  // POST /api/projects/:id/analyze
  // GET  /api/projects/:id/analysis
  app.post('/api/projects/:id/analyze', requireProject);
  app.get('/api/projects/:id/analysis', requireProject);
  app.use('/api/projects', analysisRoutes);

  // Brief, Checklist & Questions endpoints:
  // POST /api/projects/:id/brief
  // GET  /api/projects/:id/brief
  // PUT  /api/briefs/:id
  app.post('/api/projects/:id/brief', requireProject);
  app.get('/api/projects/:id/brief', requireProject);
  app.use('/api/projects', projectBriefRoutes);
  app.use('/api/briefs', briefRoutes);

  // Project create, list, read, update, delete
  app.use('/api/projects', projectRoutes);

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

  connectDatabase()
    .then(() => {
      analysisService.setRepository(new MongoAnalysisRepository());
      briefService.setRepository(new MongoBriefRepository());
      app.listen(port, () => {
        console.log(`BriefReady server listening on http://localhost:${port}`);
        console.log(`Gemini API configured: ${isGeminiConfigured() ? 'yes' : 'no'}`);
      });
    })
    .catch((error: Error) => {
      console.error(`Could not connect to MongoDB: ${error.message}`);
      process.exit(1);
    });
}
