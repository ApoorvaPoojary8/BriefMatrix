import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import express from 'express';
import { validateAnalyzeRequest } from '../middleware/validateRequest';
import { createBriefRouter, createProjectBriefRouter } from '../routes/briefRoutes';
import { AnalysisService, InMemoryAnalysisRepository } from '../services/analysisService';
import {
  BriefService,
  InMemoryBriefRepository,
  buildBriefFromAnalysis,
} from '../services/briefService';
import { GeminiService } from '../services/geminiService';
import {
  AppError,
  type AnalysisRecord,
  type ApiErrorResponse,
  type ApiSuccessResponse,
} from '../types/analysis';
import type { BriefRecord } from '../types/brief';

function makeSampleAnalysis(projectId = 'proj-1'): AnalysisRecord {
  return {
    id: 'analysis-1',
    projectId,
    originalRequest:
      'Build a clothing brand website with Home and Shop pages. We will supply product photos. Launch ASAP.',
    requirements: [
      {
        id: 'req-1',
        category: 'deliverable',
        title: 'Clothing brand website',
        description: 'Website for the client clothing brand.',
        classification: 'Confirmed',
        evidenceQuote: 'clothing brand website',
        clarificationReason: null,
      },
      {
        id: 'req-2',
        category: 'page',
        title: 'Home and Shop pages',
        description: 'Include Home and Shop pages.',
        classification: 'Confirmed',
        evidenceQuote: 'Home and Shop pages',
        clarificationReason: null,
      },
      {
        id: 'req-3',
        category: 'client_responsibility',
        title: 'Supply product photos',
        description: 'Client supplies product photos.',
        classification: 'Confirmed',
        evidenceQuote: 'We will supply product photos',
        clarificationReason: null,
      },
      {
        id: 'req-4',
        category: 'deadline',
        title: 'Launch timeline',
        description: 'Client requested ASAP launch.',
        classification: 'Unclear',
        evidenceQuote: 'Launch ASAP',
        clarificationReason: 'ASAP does not specify an exact launch date.',
      },
      {
        id: 'req-5',
        category: 'acceptance_criteria',
        title: 'Definition of done',
        description: 'No acceptance criteria stated.',
        classification: 'Missing',
        evidenceQuote: null,
        clarificationReason: 'Required before project sign-off.',
      },
    ],
    vagueTerms: [
      {
        term: 'ASAP',
        evidenceQuote: 'Launch ASAP',
        reason: 'No exact date.',
        suggestedClarification: 'Provide target launch date.',
      },
    ],
    missingDecisions: [
      {
        topic: 'Budget',
        importance: 'high',
        description: 'No budget specified.',
        impact: 'Blocks accurate scoping.',
      },
    ],
    clarificationQuestions: [
      {
        id: 'q-1',
        question: 'What is your target launch date?',
        priority: 'high',
        relatedTo: 'Launch timeline',
        rationale: 'Replaces ASAP with a concrete date.',
      },
      {
        id: 'q-2',
        question: 'What is your approved budget range?',
        priority: 'high',
        relatedTo: 'Budget',
        rationale: 'Confirms scope feasibility.',
      },
    ],
    summary: {
      totalRequirements: 5,
      confirmedCount: 3,
      unclearCount: 1,
      missingCount: 1,
      vagueTermsCount: 1,
      missingDecisionsCount: 1,
      questionsCount: 2,
      flaggedItemsCount: 4,
    },
    verification: {
      downgradedRequirements: 0,
      sanitizedMissingEvidence: 0,
      removedVagueTerms: 0,
      supplementedVagueTerms: 0,
      deduplicatedQuestions: 0,
      warnings: [],
    },
    metadata: {
      model: 'gemini-2.5-flash',
      promptVersion: '1.0.0',
      analysisVersion: 1,
    },
    createdAt: '2026-12-29T10:00:00.000Z',
    updatedAt: '2026-12-29T10:00:00.000Z',
  };
}

describe('buildBriefFromAnalysis', () => {
  it('includes ONLY confirmed requirements in brief sections and checklist, marking unresolved fields "To be confirmed"', () => {
    const analysis = makeSampleAnalysis();
    const brief = buildBriefFromAnalysis(analysis);

    assert.equal(brief.deliverables.length, 1);
    assert.equal(brief.pages.length, 1);
    assert.equal(brief.responsibilities.length, 1);
    assert.equal(brief.responsibilities[0].owner, 'client');

    // Unclear deadline and Missing acceptance criteria must NOT appear in confirmed sections.
    assert.equal(brief.dates.length, 0);
    assert.equal(brief.acceptanceCriteria.length, 0);

    // Checklist generated strictly from the 3 confirmed items.
    assert.equal(brief.checklist.length, 3);
    assert.ok(brief.checklist.every((item) => item.completed === false));
    assert.ok(
      brief.checklist.every((item) => ['req-1', 'req-2', 'req-3'].includes(item.sourceRequirementId ?? ''))
    );

    // All unresolved fields are marked "To be confirmed".
    assert.ok(brief.unresolvedFields.every((f) => f.status === 'To be confirmed'));
    assert.ok(brief.unresolvedFields.some((f) => f.field === 'Launch timeline'));
    assert.ok(brief.unresolvedFields.some((f) => f.field === 'Definition of done'));
    assert.ok(brief.unresolvedFields.some((f) => f.field === 'Budget'));
    assert.ok(brief.unresolvedFields.some((f) => f.field === 'Dates & Deadlines'));
    assert.ok(brief.unresolvedFields.some((f) => f.field === 'Acceptance Criteria'));

    // Questions copied from analysis.
    assert.equal(brief.questions.length, 2);
  });
});

describe('validateAnalyzeRequest fallback to saved project request', () => {
  it('uses res.locals.projectOriginalRequest when body omits originalRequest', () => {
    const req = { body: {} } as express.Request;
    const res = {
      locals: {
        projectOriginalRequest: 'Build a simple portfolio website with About and Contact pages.',
      },
    } as unknown as express.Response;
    let capturedError: unknown;

    validateAnalyzeRequest(req, res, (err?: unknown) => {
      capturedError = err;
    });

    assert.equal(capturedError, undefined);
    assert.equal(
      req.body.originalRequest,
      'Build a simple portfolio website with About and Contact pages.'
    );
  });
});

describe('HTTP endpoints: POST/GET /api/projects/:id/brief & PUT /api/briefs/:id', () => {
  function createTestSetup() {
    const analysisRepo = new InMemoryAnalysisRepository();
    const analysisSvc = new AnalysisService(
      new GeminiService(async () => ''),
      analysisRepo
    );
    const briefSvc = new BriefService(analysisSvc, new InMemoryBriefRepository());

    const app = express();
    app.use(express.json());
    app.use('/api/projects', createProjectBriefRouter(briefSvc));
    app.use('/api/briefs', createBriefRouter(briefSvc));
    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      if (err instanceof AppError) {
        res.status(err.statusCode).json({
          success: false,
          error: { code: err.code, message: err.message, details: err.details },
        });
        return;
      }
      res.status(500).json({ success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'error' } });
    });

    return { server: http.createServer(app), analysisRepo };
  }

  async function listen(server: http.Server): Promise<string> {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind server');
    return `http://127.0.0.1:${addr.port}`;
  }

  it('handles full brief lifecycle: 404 before analysis, generate, retrieve, edit & validation', async () => {
    const { server, analysisRepo } = createTestSetup();
    const baseUrl = await listen(server);
    const projectId = '507f1f77bcf86cd799439011';

    try {
      // No analysis yet -> 404
      const missingAnalysisRes = await fetch(`${baseUrl}/api/projects/${projectId}/brief`, {
        method: 'POST',
      });
      assert.equal(missingAnalysisRes.status, 404);
      const missingAnalysisBody = (await missingAnalysisRes.json()) as ApiErrorResponse;
      assert.equal(missingAnalysisBody.error.code, 'ANALYSIS_NOT_FOUND');

      // Seed saved analysis
      await analysisRepo.save(makeSampleAnalysis(projectId));

      // No brief yet -> 404
      const notFoundBrief = await fetch(`${baseUrl}/api/projects/${projectId}/brief`);
      assert.equal(notFoundBrief.status, 404);

      // Generate brief -> 200
      const genRes = await fetch(`${baseUrl}/api/projects/${projectId}/brief`, { method: 'POST' });
      assert.equal(genRes.status, 200);
      const genBody = (await genRes.json()) as ApiSuccessResponse<BriefRecord>;
      assert.equal(genBody.success, true);
      const briefId = genBody.data.id;
      assert.equal(genBody.data.checklist.length, 3);

      // Retrieve brief -> 200
      const getRes = await fetch(`${baseUrl}/api/projects/${projectId}/brief`);
      assert.equal(getRes.status, 200);
      const getBody = (await getRes.json()) as ApiSuccessResponse<BriefRecord>;
      assert.equal(getBody.data.id, briefId);

      // Empty update -> 400
      const badUpdate = await fetch(`${baseUrl}/api/briefs/${briefId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(badUpdate.status, 400);

      // Valid update (edit overview + mark first checklist item completed) -> 200
      const updatedChecklist = genBody.data.checklist.map((item, idx) =>
        idx === 0 ? { ...item, completed: true } : item
      );
      const putRes = await fetch(`${baseUrl}/api/briefs/${briefId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          overview: 'Updated editable project brief overview.',
          checklist: updatedChecklist,
        }),
      });
      assert.equal(putRes.status, 200);
      const putBody = (await putRes.json()) as ApiSuccessResponse<BriefRecord>;
      assert.equal(putBody.data.overview, 'Updated editable project brief overview.');
      assert.equal(putBody.data.checklist[0].completed, true);
      assert.equal(putBody.data.checklist[1].completed, false);

      // Unknown brief id -> 404
      const unknownBrief = await fetch(`${baseUrl}/api/briefs/nonexistent-brief-id`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overview: 'Should fail.' }),
      });
      assert.equal(unknownBrief.status, 404);
    } finally {
      server.close();
    }
  });
});
