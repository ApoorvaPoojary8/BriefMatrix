import { z } from 'zod';
import {
  PRIORITY_LEVELS,
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_CLASSIFICATIONS,
  AppError,
  type AIAnalysisPayload,
  type AnalysisSummary,
  type ClarificationQuestion,
  type EvidenceVerificationReport,
  type ExtractedRequirement,
  type MissingDecision,
  type PriorityLevel,
  type VagueTerm,
} from '../types/analysis';
import { COMMON_VAGUE_TERMS } from './promptBuilder';

const PRIORITY_ORDER: Record<PriorityLevel, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const RequirementSchema = z.object({
  id: z.string().trim().min(1),
  category: z.enum(REQUIREMENT_CATEGORIES),
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  classification: z.enum(REQUIREMENT_CLASSIFICATIONS),
  evidenceQuote: z.string().trim().nullable().optional().default(null),
  clarificationReason: z.string().trim().nullable().optional().default(null),
});

const VagueTermSchema = z.object({
  term: z.string().trim().min(1),
  evidenceQuote: z.string().trim().min(1),
  reason: z.string().trim().min(1),
  suggestedClarification: z.string().trim().min(1),
});

const MissingDecisionSchema = z.object({
  topic: z.string().trim().min(1),
  importance: z.enum(PRIORITY_LEVELS),
  description: z.string().trim().min(1),
  impact: z.string().trim().min(1),
});

const ClarificationQuestionSchema = z.object({
  id: z.string().trim().min(1),
  question: z.string().trim().min(1),
  priority: z.enum(PRIORITY_LEVELS),
  relatedTo: z.string().trim().min(1),
  rationale: z.string().trim().min(1),
});

const AIAnalysisResponseSchema = z.object({
  requirements: z.array(RequirementSchema),
  vagueTerms: z.array(VagueTermSchema),
  missingDecisions: z.array(MissingDecisionSchema),
  clarificationQuestions: z.array(ClarificationQuestionSchema),
});

export interface ValidatedAnalysisResult extends AIAnalysisPayload {
  summary: AnalysisSummary;
  verification: EvidenceVerificationReport;
}

/**
 * Strips surrounding markdown code fences if a model accidentally wraps JSON output.
 */
function stripCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = /^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i.exec(trimmed);
  return fencedMatch ? fencedMatch[1].trim() : trimmed;
}

/**
 * Normalizes typography and whitespace strictly for resilient exact-phrase matching
 * against the original request (does not permit paraphrasing or fabrication).
 */
function normalizeForQuoteMatch(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Verifies whether a candidate evidence quote exists verbatim (up to whitespace/quote normalization)
 * inside the original project request.
 */
export function isQuotePresentInRequest(
  quote: string | null | undefined,
  originalRequest: string
): boolean {
  if (!quote) {
    return false;
  }
  const normalizedQuote = normalizeForQuoteMatch(quote);
  if (normalizedQuote.length < 2) {
    return false;
  }
  const normalizedSource = normalizeForQuoteMatch(originalRequest);
  return normalizedSource.includes(normalizedQuote);
}

/**
 * Extracts a short verbatim snippet from originalRequest surrounding a regex match.
 */
function extractVerbatimSnippet(originalRequest: string, matchIndex: number, matchLength: number): string {
  const sentences = originalRequest.split(/(?<=[.!?\n])\s+/);
  let cursor = 0;

  for (const sentence of sentences) {
    const start = originalRequest.indexOf(sentence, cursor);
    if (start === -1) {
      continue;
    }
    const end = start + sentence.length;
    if (matchIndex >= start && matchIndex < end) {
      const trimmed = sentence.trim();
      if (trimmed.length <= 220) {
        return trimmed;
      }
      break;
    }
    cursor = end;
  }

  const windowStart = Math.max(0, matchIndex - 30);
  const windowEnd = Math.min(originalRequest.length, matchIndex + matchLength + 30);
  return originalRequest.slice(windowStart, windowEnd).trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findExactTermMatch(
  term: string,
  originalRequest: string
): { matchedText: string; index: number } | null {
  const pattern = new RegExp(`(?<![a-zA-Z0-9])${escapeRegExp(term)}(?![a-zA-Z0-9])`, 'i');
  const match = pattern.exec(originalRequest);
  if (!match) {
    return null;
  }
  return { matchedText: match[0], index: match.index };
}

/**
 * Checks common subjective terms verbatim in the request so none are silently missed.
 * Never fabricates text: only extracts exact occurrences present in originalRequest.
 */
function findMissedCommonVagueTerms(
  originalRequest: string,
  existingTerms: VagueTerm[]
): VagueTerm[] {
  const seen = new Set(existingTerms.map((item) => item.term.toLowerCase()));
  const supplemented: VagueTerm[] = [];

  for (const term of COMMON_VAGUE_TERMS) {
    if (seen.has(term)) {
      continue;
    }
    const match = findExactTermMatch(term, originalRequest);
    if (!match) {
      continue;
    }

    // Avoid adding "quick" if "quickly" was already flagged at the same spot.
    if (term === 'quick' && seen.has('quickly')) {
      continue;
    }
    if (term === 'user friendly' && seen.has('user-friendly')) {
      continue;
    }
    if (term === 'user-friendly' && seen.has('user friendly')) {
      continue;
    }

    seen.add(term);
    supplemented.push({
      term: match.matchedText,
      evidenceQuote: extractVerbatimSnippet(originalRequest, match.index, match.matchedText.length),
      reason: `"${match.matchedText}" is subjective and can be interpreted differently by the client and developer.`,
      suggestedClarification: `Ask the client to define concrete, measurable criteria or examples for what "${match.matchedText}" means for this project.`,
    });
  }

  return supplemented;
}

/**
 * Parses raw text from Gemini into a JSON object, throwing HTTP 502 on malformed JSON.
 */
export function parseAIJson(rawText: string): unknown {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new AppError(
      502,
      'EMPTY_AI_RESPONSE',
      'AI returned an empty response. Please retry the analysis.'
    );
  }

  const cleaned = stripCodeFences(rawText);
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new AppError(
      502,
      'INVALID_AI_RESPONSE',
      'AI returned malformed JSON that could not be parsed.'
    );
  }
}

/**
 * Validates Gemini's structured JSON response against the Zod schema, verifies every
 * evidence quote strictly against the original request, prevents fabricated evidence,
 * deduplicates questions, and computes summary statistics.
 */
export function validateAndVerifyAIResponse(
  rawInput: string | unknown,
  originalRequest: string
): ValidatedAnalysisResult {
  const parsedJson = typeof rawInput === 'string' ? parseAIJson(rawInput) : rawInput;
  const validation = AIAnalysisResponseSchema.safeParse(parsedJson);

  if (!validation.success) {
    throw new AppError(
      502,
      'INVALID_AI_RESPONSE',
      'AI response did not conform to the required analysis schema.',
      validation.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
    );
  }

  const payload = validation.data;
  const warnings: string[] = [];
  let downgradedRequirements = 0;
  let sanitizedMissingEvidence = 0;
  let removedVagueTerms = 0;
  let deduplicatedQuestions = 0;

  // 1. Verify requirements and evidence traceability.
  const verifiedRequirements: ExtractedRequirement[] = payload.requirements.map((req, index) => {
    const id = req.id || `req-${index + 1}`;
    const rawQuote = req.evidenceQuote?.trim() || null;

    if (req.classification === 'Missing') {
      if (rawQuote !== null) {
        sanitizedMissingEvidence += 1;
        warnings.push(
          `Removed unexpected evidence quote from Missing requirement "${req.title}".`
        );
      }
      return {
        ...req,
        id,
        evidenceQuote: null,
        clarificationReason: req.clarificationReason?.trim() || null,
      };
    }

    // Confirmed or Unclear MUST have a verified verbatim quote from originalRequest.
    if (!isQuotePresentInRequest(rawQuote, originalRequest)) {
      downgradedRequirements += 1;
      warnings.push(
        `Downgraded "${req.title}" from ${req.classification} to Missing because the evidence quote could not be verified verbatim in the original request.`
      );
      return {
        ...req,
        id,
        classification: 'Missing',
        evidenceQuote: null,
        clarificationReason:
          req.clarificationReason?.trim() ||
          `Original ${req.classification} classification could not be verified against the client request.`,
      };
    }

    return {
      ...req,
      id,
      evidenceQuote: rawQuote,
      clarificationReason:
        req.classification === 'Confirmed'
          ? null
          : req.clarificationReason?.trim() ||
            'Mentioned in the original request but requires further clarification.',
    };
  });

  // 2. Verify vague terms appear verbatim in the original request and deduplicate.
  const seenVagueTerms = new Set<string>();
  const verifiedVagueTerms: VagueTerm[] = [];

  for (const item of payload.vagueTerms) {
    const normalizedTerm = item.term.toLowerCase();
    const quoteVerified = isQuotePresentInRequest(item.evidenceQuote, originalRequest);
    const termFound = findExactTermMatch(item.term, originalRequest);

    if (!quoteVerified && !termFound) {
      removedVagueTerms += 1;
      warnings.push(`Removed unverified vague term "${item.term}" not found in the original request.`);
      continue;
    }

    if (seenVagueTerms.has(normalizedTerm)) {
      continue;
    }
    seenVagueTerms.add(normalizedTerm);

    verifiedVagueTerms.push({
      ...item,
      evidenceQuote: quoteVerified
        ? item.evidenceQuote
        : extractVerbatimSnippet(originalRequest, termFound!.index, termFound!.matchedText.length),
    });
  }

  // Supplement any well-known vague terms present verbatim that the model overlooked.
  const supplementedTerms = findMissedCommonVagueTerms(originalRequest, verifiedVagueTerms);
  if (supplementedTerms.length > 0) {
    warnings.push(
      `Added ${supplementedTerms.length} verbatim vague term(s) detected in the original request.`
    );
  }
  const finalVagueTerms: VagueTerm[] = [...verifiedVagueTerms, ...supplementedTerms];

  // 3. Deduplicate and sort missing decisions by importance.
  const seenTopics = new Set<string>();
  const sortedMissingDecisions: MissingDecision[] = payload.missingDecisions
    .filter((decision) => {
      const key = normalizeForQuoteMatch(decision.topic);
      if (seenTopics.has(key)) {
        return false;
      }
      seenTopics.add(key);
      return true;
    })
    .sort((a, b) => PRIORITY_ORDER[a.importance] - PRIORITY_ORDER[b.importance]);

  // 4. Deduplicate and sort clarification questions by priority.
  const seenQuestions = new Set<string>();
  const sortedQuestions: ClarificationQuestion[] = [];

  for (const item of payload.clarificationQuestions) {
    const key = normalizeForQuoteMatch(item.question).replace(/[?.!]+$/, '');
    if (seenQuestions.has(key)) {
      deduplicatedQuestions += 1;
      continue;
    }
    seenQuestions.add(key);
    sortedQuestions.push(item);
  }

  sortedQuestions.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  // Re-assign clean sequential IDs only if duplicates existed or IDs were blank.
  const finalQuestions: ClarificationQuestion[] = sortedQuestions.map((q, idx) => ({
    ...q,
    id: q.id || `q-${idx + 1}`,
  }));

  // 5. Compute summary counts strictly from verified outputs.
  const confirmedCount = verifiedRequirements.filter((r) => r.classification === 'Confirmed').length;
  const unclearCount = verifiedRequirements.filter((r) => r.classification === 'Unclear').length;
  const missingCount = verifiedRequirements.filter((r) => r.classification === 'Missing').length;

  const summary: AnalysisSummary = {
    totalRequirements: verifiedRequirements.length,
    confirmedCount,
    unclearCount,
    missingCount,
    vagueTermsCount: finalVagueTerms.length,
    missingDecisionsCount: sortedMissingDecisions.length,
    questionsCount: finalQuestions.length,
    flaggedItemsCount:
      unclearCount + missingCount + finalVagueTerms.length + sortedMissingDecisions.length,
  };

  return {
    requirements: verifiedRequirements,
    vagueTerms: finalVagueTerms,
    missingDecisions: sortedMissingDecisions,
    clarificationQuestions: finalQuestions,
    summary,
    verification: {
      downgradedRequirements,
      sanitizedMissingEvidence,
      removedVagueTerms,
      supplementedVagueTerms: supplementedTerms.length,
      deduplicatedQuestions,
      warnings,
    },
  };
}
