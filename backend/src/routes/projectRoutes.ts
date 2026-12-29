import { Router, type NextFunction, type Request, type Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { Analysis } from '../models/Analysis';
import { Brief } from '../models/Brief';
import { Project } from '../models/Project';
import { AppError } from '../types/analysis';

const fields = {
  title: z.string().trim().min(1).max(200),
  clientName: z.string().trim().max(200),
  originalRequest: z.string().trim().max(20_000),
};
const createSchema = z.object({
  title: fields.title,
  clientName: fields.clientName.optional(),
  originalRequest: fields.originalRequest.optional(),
});
const updateSchema = z
  .object(fields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update.');

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AppError(400, 'VALIDATION_ERROR', `${issue.path.join('.') || 'body'}: ${issue.message}`);
  }
  return result.data;
}

const notFound = () => new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');

/** Rejects requests for projects that do not exist and exposes saved originalRequest. */
export async function requireProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw notFound();
    const project = await Project.findById(id).select('originalRequest').lean();
    if (!project) throw notFound();
    if (project.originalRequest) {
      res.locals.projectOriginalRequest = project.originalRequest;
    }
    next();
  } catch (error) {
    next(error);
  }
}

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch(next);
};

const router = Router();

router.post('/', handle(async (req, res) => {
  const project = await Project.create(parse(createSchema, req.body));
  res.status(201).json({ success: true, data: project });
}));

router.get('/', handle(async (_req, res) => {
  const projects = await Project.find().sort({ createdAt: -1 });
  res.json({ success: true, data: projects });
}));

router.get('/:id', requireProject, handle(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw notFound();
  res.json({ success: true, data: project });
}));

router.patch('/:id', requireProject, handle(async (req, res) => {
  const changes = parse(updateSchema, req.body);
  const project = await Project.findByIdAndUpdate(req.params.id, changes, { new: true, runValidators: true });
  if (!project) throw notFound();
  res.json({ success: true, data: project });
}));

router.delete('/:id', requireProject, handle(async (req, res) => {
  await Promise.all([
    Brief.deleteOne({ projectId: req.params.id }),
    Analysis.deleteOne({ projectId: req.params.id }),
  ]);
  await Project.deleteOne({ _id: req.params.id });
  res.json({ success: true, data: { id: req.params.id } });
}));

export default router;
