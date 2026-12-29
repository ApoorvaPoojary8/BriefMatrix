import type {
  ClarificationQuestion,
  PriorityLevel,
  RequirementCategory,
} from './analysis';

/**
 * Confirmed item included in an editable project brief, traceable to an evidence quote.
 */
export interface BriefItem {
  id: string;
  title: string;
  description: string;
  evidenceQuote: string | null;
}

/**
 * Stated client or developer responsibility included in the brief.
 */
export interface BriefResponsibility extends BriefItem {
  owner: 'client' | 'developer';
}

/**
 * Unresolved field in the brief explicitly marked "To be confirmed" (FR-07).
 */
export interface UnresolvedField {
  id: string;
  field: string;
  status: 'To be confirmed';
  source: 'unclear_requirement' | 'missing_requirement' | 'missing_decision' | 'section_gap';
  category: RequirementCategory | 'decision';
  reason: string;
  importance: PriorityLevel;
  evidenceQuote: string | null;
}

/**
 * Actionable checklist item generated strictly from Confirmed requirements (FR-08).
 */
export interface ChecklistItem {
  id: string;
  task: string;
  category: RequirementCategory;
  sourceRequirementId: string | null;
  completed: boolean;
}

/**
 * Persistence-ready Brief record aligned with the MongoDB `briefs` collection design.
 */
export interface BriefRecord {
  id: string;
  projectId: string;
  overview: string;
  objectives: string[];
  deliverables: BriefItem[];
  features: BriefItem[];
  pages: BriefItem[];
  constraints: BriefItem[];
  dates: BriefItem[];
  responsibilities: BriefResponsibility[];
  acceptanceCriteria: BriefItem[];
  unresolvedFields: UnresolvedField[];
  checklist: ChecklistItem[];
  questions: ClarificationQuestion[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Editable subset of fields accepted by PUT /api/briefs/:id.
 */
export type UpdateBriefPayload = Partial<
  Pick<
    BriefRecord,
    | 'overview'
    | 'objectives'
    | 'deliverables'
    | 'features'
    | 'pages'
    | 'constraints'
    | 'dates'
    | 'responsibilities'
    | 'acceptanceCriteria'
    | 'unresolvedFields'
    | 'checklist'
    | 'questions'
  >
>;

/**
 * Storage contract allowing MongoDB/Mongoose and in-memory implementations to be swapped cleanly.
 */
export interface BriefRepository {
  save(record: BriefRecord): Promise<BriefRecord>;
  findByProjectId(projectId: string): Promise<BriefRecord | null>;
  findById(id: string): Promise<BriefRecord | null>;
  deleteByProjectId(projectId: string): Promise<void>;
}
