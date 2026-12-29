/**
 * Supported requirement categories defined by the BriefReady specification.
 */
export const REQUIREMENT_CATEGORIES = [
  'deliverable',
  'feature',
  'page',
  'constraint',
  'deadline',
  'client_responsibility',
  'developer_responsibility',
  'acceptance_criteria',
] as const;

export type RequirementCategory = (typeof REQUIREMENT_CATEGORIES)[number];

/**
 * Evidence-backed classification for each extracted requirement.
 */
export const REQUIREMENT_CLASSIFICATIONS = [
  'Confirmed',
  'Unclear',
  'Missing',
] as const;

export type RequirementClassification = (typeof REQUIREMENT_CLASSIFICATIONS)[number];

/**
 * Priority / importance levels for missing decisions and clarification questions.
 */
export const PRIORITY_LEVELS = ['high', 'medium', 'low'] as const;

export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

/**
 * Single extracted requirement with classification and traceable evidence.
 */
export interface ExtractedRequirement {
  id: string;
  category: RequirementCategory;
  title: string;
  description: string;
  classification: RequirementClassification;
  /** Exact verbatim phrase from the original request (Confirmed/Unclear only; null for Missing). */
  evidenceQuote: string | null;
  /** Explanation of why the item is ambiguous or incomplete (mainly for Unclear items). */
  clarificationReason: string | null;
}

/**
 * Vague or subjective term detected verbatim in the original project request.
 */
export interface VagueTerm {
  term: string;
  evidenceQuote: string;
  reason: string;
  suggestedClarification: string;
}

/**
 * Important unresolved project decision omitted from the original request.
 */
export interface MissingDecision {
  topic: string;
  importance: PriorityLevel;
  description: string;
  impact: string;
}

/**
 * Prioritized, professional client clarification question.
 */
export interface ClarificationQuestion {
  id: string;
  question: string;
  priority: PriorityLevel;
  relatedTo: string;
  rationale: string;
}

/**
 * Raw structured JSON shape expected from Google Gemini before enrichment.
 */
export interface AIAnalysisPayload {
  requirements: ExtractedRequirement[];
  vagueTerms: VagueTerm[];
  missingDecisions: MissingDecision[];
  clarificationQuestions: ClarificationQuestion[];
}

/**
 * Aggregate counts for dashboard summaries and quick inspection.
 */
export interface AnalysisSummary {
  totalRequirements: number;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  vagueTermsCount: number;
  missingDecisionsCount: number;
  questionsCount: number;
  flaggedItemsCount: number;
}

/**
 * Audit report describing adjustments made by backend evidence verification.
 */
export interface EvidenceVerificationReport {
  downgradedRequirements: number;
  sanitizedMissingEvidence: number;
  removedVagueTerms: number;
  supplementedVagueTerms: number;
  deduplicatedQuestions: number;
  warnings: string[];
}

/**
 * Metadata tracking how an analysis record was generated.
 */
export interface AnalysisMetadata {
  model: string;
  promptVersion: string;
  analysisVersion: number;
}

/**
 * Persistence-ready Analysis record aligned with the MongoDB `analyses` collection design.
 * Note: `id` maps cleanly to MongoDB `_id` once Mongoose integration is connected.
 */
export interface AnalysisRecord {
  id: string;
  projectId: string;
  originalRequest: string;
  requirements: ExtractedRequirement[];
  vagueTerms: VagueTerm[];
  missingDecisions: MissingDecision[];
  clarificationQuestions: ClarificationQuestion[];
  summary: AnalysisSummary;
  verification: EvidenceVerificationReport;
  metadata: AnalysisMetadata;
  createdAt: string;
  updatedAt: string;
}

/**
 * Request body contract for POST /api/projects/:id/analyze.
 */
export interface AnalyzeRequestBody {
  originalRequest: string;
}

/**
 * Standard API success envelope.
 */
export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

/**
 * Standard API error envelope.
 */
export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Storage contract allowing a future MongoDB/Mongoose repository to replace
 * the temporary in-memory store with zero changes to controllers or services.
 */
export interface AnalysisRepository {
  save(record: AnalysisRecord): Promise<AnalysisRecord>;
  findByProjectId(projectId: string): Promise<AnalysisRecord | null>;
}

/**
 * Operational application error carrying an HTTP status code and machine-readable code.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}
