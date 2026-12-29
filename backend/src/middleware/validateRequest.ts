import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../types/analysis';

const MIN_REQUEST_LENGTH = 10;
const MAX_REQUEST_LENGTH = 20_000;
const MAX_PROJECT_ID_LENGTH = 128;
const PROJECT_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

const AnalyzeBodySchema = z.object({
  originalRequest: z
    .string({
      required_error: '"originalRequest" is required.',
      invalid_type_error: '"originalRequest" must be a string.',
    })
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, {
      message: '"originalRequest" cannot be empty.',
    })
    .refine((value) => value.length >= MIN_REQUEST_LENGTH, {
      message: `"originalRequest" must be at least ${MIN_REQUEST_LENGTH} characters long.`,
    })
    .refine((value) => value.length <= MAX_REQUEST_LENGTH, {
      message: `"originalRequest" must not exceed ${MAX_REQUEST_LENGTH} characters.`,
    }),
});

/**
 * Validates the `:id` route parameter so it is compatible with MongoDB ObjectIds,
 * UUIDs, and simple alphanumeric project identifiers.
 */
export function validateProjectIdParam(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const rawId = req.params.id?.trim();

  if (!rawId) {
    next(new AppError(400, 'INVALID_PROJECT_ID', 'Project id parameter is required.'));
    return;
  }

  if (rawId.length > MAX_PROJECT_ID_LENGTH || !PROJECT_ID_PATTERN.test(rawId)) {
    next(
      new AppError(
        400,
        'INVALID_PROJECT_ID',
        'Project id must contain only letters, numbers, hyphens, or underscores (max 128 characters).'
      )
    );
    return;
  }

  req.params.id = rawId;
  next();
}

/**
 * Validates the JSON payload for POST /api/projects/:id/analyze.
 * Trims outer whitespace only so internal text stays untouched for exact evidence matching.
 */
export function validateAnalyzeRequest(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    next(
      new AppError(
        400,
        'INVALID_REQUEST_BODY',
        'Request body must be a JSON object containing "originalRequest".'
      )
    );
    return;
  }

  const parsed = AnalyzeBodySchema.safeParse(req.body);

  if (!parsed.success) {
    next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid analysis request payload.',
        parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'body',
          message: issue.message,
        }))
      )
    );
    return;
  }

  req.body = {
    ...req.body,
    originalRequest: parsed.data.originalRequest,
  };
  next();
}
