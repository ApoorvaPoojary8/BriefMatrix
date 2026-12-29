import { randomUUID } from 'node:crypto';
import { AppError, type AnalysisRecord, type ExtractedRequirement } from '../types/analysis';
import type {
  BriefItem,
  BriefRecord,
  BriefRepository,
  BriefResponsibility,
  ChecklistItem,
  UnresolvedField,
  UpdateBriefPayload,
} from '../types/brief';
import {
  AnalysisService,
  analysisService as defaultAnalysisService,
} from './analysisService';

const TO_BE_CONFIRMED = 'To be confirmed' as const;

/**
 * Temporary in-memory repository for unit tests and non-DB runs.
 * Replaced in server.ts with MongoBriefRepository once MongoDB connects.
 */
export class InMemoryBriefRepository implements BriefRepository {
  private readonly byProjectId = new Map<string, BriefRecord>();
  private readonly byId = new Map<string, BriefRecord>();

  async save(record: BriefRecord): Promise<BriefRecord> {
    const cloned = structuredClone(record);
    this.byProjectId.set(record.projectId, cloned);
    this.byId.set(record.id, cloned);
    return structuredClone(cloned);
  }

  async findByProjectId(projectId: string): Promise<BriefRecord | null> {
    const found = this.byProjectId.get(projectId);
    return found ? structuredClone(found) : null;
  }

  async findById(id: string): Promise<BriefRecord | null> {
    const found = this.byId.get(id);
    return found ? structuredClone(found) : null;
  }

  async deleteByProjectId(projectId: string): Promise<void> {
    const found = this.byProjectId.get(projectId);
    if (found) {
      this.byId.delete(found.id);
      this.byProjectId.delete(projectId);
    }
  }
}

function toBriefItem(req: ExtractedRequirement): BriefItem {
  return {
    id: req.id,
    title: req.title,
    description: req.description,
    evidenceQuote: req.evidenceQuote,
  };
}

function buildOverview(analysis: AnalysisRecord, confirmedCount: number, unresolvedCount: number): string {
  const deliverables = analysis.requirements
    .filter((r) => r.classification === 'Confirmed' && r.category === 'deliverable')
    .map((r) => r.title);

  if (deliverables.length > 0) {
    return `Project scope includes ${deliverables.join(', ')}. ${confirmedCount} confirmed requirement(s) documented from the original request; ${unresolvedCount} item(s) remain "${TO_BE_CONFIRMED}".`;
  }

  if (confirmedCount > 0) {
    return `${confirmedCount} confirmed requirement(s) extracted from the original request. ${unresolvedCount} item(s) remain "${TO_BE_CONFIRMED}" before implementation begins.`;
  }

  return `Project scope is "${TO_BE_CONFIRMED}". No fully confirmed requirements could be verified from the original request; ${unresolvedCount} item(s) require client clarification.`;
}

function buildChecklistTaskText(req: ExtractedRequirement): string {
  switch (req.category) {
    case 'page':
      return `Design and implement confirmed page: ${req.title}`;
    case 'feature':
      return `Implement confirmed feature: ${req.title}`;
    case 'deliverable':
      return `Deliver confirmed scope item: ${req.title}`;
    case 'constraint':
      return `Ensure project satisfies confirmed constraint: ${req.title}`;
    case 'deadline':
      return `Plan schedule to meet confirmed deadline: ${req.title}`;
    case 'client_responsibility':
      return `Follow up with client on: ${req.title}`;
    case 'developer_responsibility':
      return `Complete developer responsibility: ${req.title}`;
    case 'acceptance_criteria':
      return `Verify acceptance criterion: ${req.title}`;
  }
}

/**
 * Deterministically builds a strictly grounded project brief from a verified AnalysisRecord.
 * - Confirmed sections & checklist contain ONLY Confirmed requirements.
 * - Unclear items, Missing items, Missing decisions, and empty core sections are recorded
 *   under `unresolvedFields` marked "To be confirmed".
 */
export function buildBriefFromAnalysis(
  analysis: AnalysisRecord,
  existingBrief?: BriefRecord | null
): BriefRecord {
  const confirmed = analysis.requirements.filter((r) => r.classification === 'Confirmed');
  const unclear = analysis.requirements.filter((r) => r.classification === 'Unclear');
  const missing = analysis.requirements.filter((r) => r.classification === 'Missing');

  const deliverables = confirmed.filter((r) => r.category === 'deliverable').map(toBriefItem);
  const features = confirmed.filter((r) => r.category === 'feature').map(toBriefItem);
  const pages = confirmed.filter((r) => r.category === 'page').map(toBriefItem);
  const constraints = confirmed.filter((r) => r.category === 'constraint').map(toBriefItem);
  const dates = confirmed.filter((r) => r.category === 'deadline').map(toBriefItem);
  const acceptanceCriteria = confirmed
    .filter((r) => r.category === 'acceptance_criteria')
    .map(toBriefItem);

  const responsibilities: BriefResponsibility[] = confirmed
    .filter(
      (r) => r.category === 'client_responsibility' || r.category === 'developer_responsibility'
    )
    .map((r) => ({
      ...toBriefItem(r),
      owner: r.category === 'client_responsibility' ? 'client' : 'developer',
    }));

  // Objectives strictly reflect confirmed deliverables and features (no invented goals).
  const objectives = [...deliverables, ...features].map((item) => item.title);

  const unresolvedFields: UnresolvedField[] = [];
  let unresolvedIndex = 1;

  for (const req of unclear) {
    unresolvedFields.push({
      id: `unres-${unresolvedIndex++}`,
      field: req.title,
      status: TO_BE_CONFIRMED,
      source: 'unclear_requirement',
      category: req.category,
      reason: req.clarificationReason ?? 'Mentioned in request but ambiguous or incomplete.',
      importance: 'high',
      evidenceQuote: req.evidenceQuote,
    });
  }

  for (const req of missing) {
    unresolvedFields.push({
      id: `unres-${unresolvedIndex++}`,
      field: req.title,
      status: TO_BE_CONFIRMED,
      source: 'missing_requirement',
      category: req.category,
      reason: req.clarificationReason ?? req.description,
      importance: 'high',
      evidenceQuote: null,
    });
  }

  for (const decision of analysis.missingDecisions) {
    unresolvedFields.push({
      id: `unres-${unresolvedIndex++}`,
      field: decision.topic,
      status: TO_BE_CONFIRMED,
      source: 'missing_decision',
      category: 'decision',
      reason: `${decision.description} Impact: ${decision.impact}`,
      importance: decision.importance,
      evidenceQuote: null,
    });
  }

  // Explicitly mark core empty sections as "To be confirmed" if no confirmed items exist.
  const coreSections: Array<{
    items: unknown[];
    field: string;
    category: ExtractedRequirement['category'];
  }> = [
    { items: deliverables, field: 'Deliverables', category: 'deliverable' },
    { items: dates, field: 'Dates & Deadlines', category: 'deadline' },
    { items: responsibilities, field: 'Responsibilities', category: 'client_responsibility' },
    { items: acceptanceCriteria, field: 'Acceptance Criteria', category: 'acceptance_criteria' },
  ];

  for (const section of coreSections) {
    if (section.items.length === 0) {
      const alreadyTracked = unresolvedFields.some(
        (u) => u.field.toLowerCase() === section.field.toLowerCase()
      );
      if (!alreadyTracked) {
        unresolvedFields.push({
          id: `unres-${unresolvedIndex++}`,
          field: section.field,
          status: TO_BE_CONFIRMED,
          source: 'section_gap',
          category: section.category,
          reason: `No confirmed ${section.field.toLowerCase()} were stated in the original request.`,
          importance: 'medium',
          evidenceQuote: null,
        });
      }
    }
  }

  // FR-08: Checklist items are generated strictly from Confirmed requirements only.
  const checklist: ChecklistItem[] = confirmed.map((req, index) => ({
    id: `chk-${index + 1}`,
    task: buildChecklistTaskText(req),
    category: req.category,
    sourceRequirementId: req.id,
    completed: false,
  }));

  const now = new Date().toISOString();

  return {
    id: existingBrief?.id ?? randomUUID(),
    projectId: analysis.projectId,
    overview: buildOverview(analysis, confirmed.length, unresolvedFields.length),
    objectives,
    deliverables,
    features,
    pages,
    constraints,
    dates,
    responsibilities,
    acceptanceCriteria,
    unresolvedFields,
    checklist,
    questions: analysis.clarificationQuestions.map((q) => ({ ...q })),
    createdAt: existingBrief?.createdAt ?? now,
    updatedAt: now,
  };
}

export class BriefService {
  private readonly analysisSvc: AnalysisService;
  private repository: BriefRepository;

  constructor(
    analysisSvc: AnalysisService = defaultAnalysisService,
    repository: BriefRepository = new InMemoryBriefRepository()
  ) {
    this.analysisSvc = analysisSvc;
    this.repository = repository;
  }

  public setRepository(repository: BriefRepository): void {
    this.repository = repository;
  }

  /**
   * Generates (or regenerates) a strictly grounded brief for a project from its saved analysis.
   */
  public async generateBriefForProject(projectId: string): Promise<BriefRecord> {
    const analysis = await this.analysisSvc.getAnalysisByProjectId(projectId);
    const existing = await this.repository.findByProjectId(projectId);
    const brief = buildBriefFromAnalysis(analysis, existing);
    return this.repository.save(brief);
  }

  /**
   * Retrieves the saved brief for a project ID.
   */
  public async getBriefByProjectId(projectId: string): Promise<BriefRecord> {
    const brief = await this.repository.findByProjectId(projectId);
    if (!brief) {
      throw new AppError(
        404,
        'BRIEF_NOT_FOUND',
        `No brief found for project "${projectId}". Run POST /api/projects/${projectId}/brief first.`
      );
    }
    return brief;
  }

  /**
   * Updates editable fields of an existing brief (including checklist completion and questions).
   */
  public async updateBrief(briefId: string, updates: UpdateBriefPayload): Promise<BriefRecord> {
    const existing = await this.repository.findById(briefId);
    if (!existing) {
      throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief "${briefId}" not found.`);
    }

    const updated: BriefRecord = {
      ...existing,
      ...updates,
      id: existing.id,
      projectId: existing.projectId,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    return this.repository.save(updated);
  }
}

export const briefService = new BriefService();
