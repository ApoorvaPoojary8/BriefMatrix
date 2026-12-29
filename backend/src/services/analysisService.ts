import { randomUUID } from 'node:crypto';
import {
  AppError,
  type AnalysisRecord,
  type AnalysisRepository,
} from '../types/analysis';
import { validateAndVerifyAIResponse } from '../utils/validateAIResponse';
import { GeminiService, geminiService as defaultGeminiService } from './geminiService';

const ANALYSIS_SCHEMA_VERSION = 1;

/**
 * Temporary in-memory repository implementing the AnalysisRepository contract.
 * Replace this via `analysisService.setRepository(mongoRepo)` once the MongoDB/Mongoose
 * `analyses` collection repository is wired in by the backend teammate.
 */
export class InMemoryAnalysisRepository implements AnalysisRepository {
  private readonly store = new Map<string, AnalysisRecord>();

  public async save(record: AnalysisRecord): Promise<AnalysisRecord> {
    const cloned = structuredClone(record);
    this.store.set(record.projectId, cloned);
    return structuredClone(cloned);
  }

  public async findByProjectId(projectId: string): Promise<AnalysisRecord | null> {
    const found = this.store.get(projectId);
    return found ? structuredClone(found) : null;
  }

  public clear(): void {
    this.store.clear();
  }
}

export class AnalysisService {
  private readonly aiService: GeminiService;
  private repository: AnalysisRepository;

  constructor(
    aiService: GeminiService = defaultGeminiService,
    repository: AnalysisRepository = new InMemoryAnalysisRepository()
  ) {
    this.aiService = aiService;
    this.repository = repository;
  }

  /**
   * Plugs in a persistent repository (e.g., MongoDB/Mongoose) without altering
   * controllers, routes, or validation logic.
   */
  public setRepository(repository: AnalysisRepository): void {
    this.repository = repository;
  }

  /**
   * Runs the full BriefReady AI Analysis pipeline:
   * 1. Call Gemini with strict grounding rules and structured JSON schema
   * 2. Parse, validate, and verify every evidence quote against originalRequest
   * 3. Build a MongoDB-compatible AnalysisRecord
   * 4. Persist via the active AnalysisRepository and return it
   */
  public async analyzeProjectRequest(
    projectId: string,
    originalRequest: string
  ): Promise<AnalysisRecord> {
    const aiResult = await this.aiService.analyzeRequest(originalRequest);
    const verified = validateAndVerifyAIResponse(aiResult.rawText, originalRequest);

    const existing = await this.repository.findByProjectId(projectId);
    const now = new Date().toISOString();

    const record: AnalysisRecord = {
      id: existing?.id ?? randomUUID(),
      projectId,
      originalRequest,
      requirements: verified.requirements,
      vagueTerms: verified.vagueTerms,
      missingDecisions: verified.missingDecisions,
      clarificationQuestions: verified.clarificationQuestions,
      summary: verified.summary,
      verification: verified.verification,
      metadata: {
        model: aiResult.model,
        promptVersion: aiResult.promptVersion,
        analysisVersion: ANALYSIS_SCHEMA_VERSION,
      },
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    return this.repository.save(record);
  }

  /**
   * Retrieves the latest saved analysis for a given project ID.
   */
  public async getAnalysisByProjectId(projectId: string): Promise<AnalysisRecord> {
    const record = await this.repository.findByProjectId(projectId);

    if (!record) {
      throw new AppError(
        404,
        'ANALYSIS_NOT_FOUND',
        `No analysis found for project "${projectId}". Run POST /api/projects/${projectId}/analyze first.`
      );
    }

    return record;
  }
}

export const analysisService = new AnalysisService();
