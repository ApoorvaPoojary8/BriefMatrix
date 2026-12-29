import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  AppError,
  PRIORITY_LEVELS,
  REQUIREMENT_CATEGORIES,
} from '../types/analysis';

const MIN_REQUEST_LENGTH = 10;
const MAX_REQUEST_LENGTH = 20_000;
const MAX_PROJECT_ID_LENGTH = 128;
const PROJECT_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

const OriginalRequestSchema = z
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
  });

const AnalyzeBodySchema = z.object({
  originalRequest: OriginalRequestSchema,
});

const BriefItemSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().max(2_000),
  evidenceQuote: z.string().trim().nullable().optional().default(null),
});

const BriefResponsibilitySchema = BriefItemSchema.extend({
  owner: z.enum(['client', 'developer']),
});

const UnresolvedFieldSchema = z.object({
  id: z.string().trim().min(1),
  field: z.string().trim().min(1).max(300),
  status: z.literal('To be confirmed'),
  source: z.enum([
    'unclear_requirement',
    'missing_requirement',
    'missing_decision',
    'section_gap',
  ]),
  category: z.union([z.enum(REQUIREMENT_CATEGORIES), z.literal('decision')]),
  reason: z.string().trim().max(2_000),
  importance: z.enum(PRIORITY_LEVELS),
  evidenceQuote: z.string().trim().nullable().optional().default(null),
});

const ChecklistItemSchema = z.object({
  id: z.string().trim().min(1),
  task: z.string().trim().min(1).max(500),
  category: z.enum(REQUIREMENT_CATEGORIES),
  sourceRequirementId: z.string().trim().nullable().optional().default(null),
  completed: z.boolean(),
});

const ClarificationQuestionSchema = z.object({
  id: z.string().trim().min(1),
  question: z.string().trim().min(1).max(500),
  priority: z.enum(PRIORITY_LEVELS),
  relatedTo: z.string().trim().min(1).max(200),
  rationale: z.string().trim().max(1_000),
});

const UpdateBriefBodySchema = z
  .object({
    overview: z.string().trim().min(1).max(4_000),
    objectives: z.array(z.string().trim().min(1).max(500)),
    deliverables: z.array(BriefItemSchema),
    features: z.array(BriefItemSchema),
    pages: z.array(BriefItemSchema),
    constraints: z.array(BriefItemSchema),
    dates: z.array(BriefItemSchema),
    responsibilities: z.array(BriefResponsibilitySchema),
    acceptanceCriteria: z.array(BriefItemSchema),
    unresolvedFields: z.array(UnresolvedFieldSchema),
    checklist: z.array(ChecklistItemSchema),
    questions: z.array(ClarificationQuestionSchema),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Provide at least one editable brief field to update.',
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
 * Falls back to `res.locals.projectOriginalRequest` when attached by `requireProject`
 * and omitted from the request body. Trims outer whitespace only so internal text
 * stays untouched for exact evidence matching.
 */
export function validateAnalyzeRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const body =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : {};

  const hasBodyRequest = Object.prototype.hasOwnProperty.call(body, 'originalRequest');
  const savedRequest =
    typeof res.locals.projectOriginalRequest === 'string'
      ? res.locals.projectOriginalRequest
      : undefined;

  const candidate = hasBodyRequest ? body.originalRequest : savedRequest;

  if (candidate === undefined) {
    next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        '"originalRequest" is required (provide it in the request body or save it on the project first).'
      )
    );
    return;
  }

  const parsed = AnalyzeBodySchema.safeParse({ originalRequest: candidate });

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
    ...body,
    originalRequest: parsed.data.originalRequest,
  };
  next();
}

/**
 * Validates the JSON payload for PUT /api/briefs/:id.
 */
export function validateBriefUpdateRequest(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    next(
      new AppError(
        400,
        'INVALID_REQUEST_BODY',
        'Request body must be a JSON object with at least one editable brief field.'
      )
    );
    return;
  }

  const parsed = UpdateBriefBodySchema.safeParse(req.body);

  if (!parsed.success) {
    next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid brief update payload.',
        parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'body',
          message: issue.message,
        }))
      )
    );
    return;
  }

  req.body = parsed.data;
  next();
}
