import { getGeminiClient, getGeminiConfig } from '../config/gemini';
import { AppError } from '../types/analysis';
import {
  ANALYSIS_RESPONSE_SCHEMA,
  PROMPT_VERSION,
  SYSTEM_INSTRUCTION,
  buildAnalysisPrompt,
} from '../utils/promptBuilder';

export interface GeminiAnalysisRawResult {
  rawText: string;
  model: string;
  promptVersion: string;
}

/**
 * Abstraction for the low-level AI text generation call (enables clean unit testing).
 */
export type GeminiInvoker = (
  prompt: string,
  config: { model: string; timeoutMs: number; maxOutputTokens: number }
) => Promise<string | undefined>;

async function defaultGeminiInvoker(
  prompt: string,
  config: { model: string; timeoutMs: number; maxOutputTokens: number }
): Promise<string | undefined> {
  const ai = getGeminiClient();

  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new AppError(
          504,
          'GEMINI_TIMEOUT',
          `AI analysis timed out after ${config.timeoutMs}ms. Please try again.`
        )
      );
    }, config.timeoutMs);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: config.model,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: ANALYSIS_RESPONSE_SCHEMA,
          temperature: 0.1,
          maxOutputTokens: config.maxOutputTokens,
        },
      }),
      timeoutPromise,
    ]);

    return response.text;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/**
 * Translates Gemini SDK / network / quota failures into safe, user-facing AppError instances
 * without exposing API keys or internal stack details.
 */
function mapGeminiError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : undefined;

  if (status === 429 || /rate limit|quota|resource_exhausted/i.test(rawMessage)) {
    return new AppError(
      429,
      'GEMINI_RATE_LIMITED',
      'AI analysis quota or rate limit exceeded. Please wait and try again.'
    );
  }

  if (status === 401 || status === 403 || /api key|permission_denied|unauthenticated/i.test(rawMessage)) {
    return new AppError(
      502,
      'GEMINI_AUTH_ERROR',
      'Failed to authenticate with the AI service. Please verify server API configuration.'
    );
  }

  if (/safety|blocked|recitation/i.test(rawMessage)) {
    return new AppError(
      422,
      'GEMINI_CONTENT_BLOCKED',
      'The AI service could not process this request due to content safety filters.'
    );
  }

  if (/timeout|timed out|abort/i.test(rawMessage)) {
    return new AppError(
      504,
      'GEMINI_TIMEOUT',
      'AI analysis request timed out. Please try again.'
    );
  }

  return new AppError(
    502,
    'GEMINI_API_ERROR',
    'Failed to retrieve an analysis from the AI service. Please try again later.'
  );
}

export class GeminiService {
  private readonly invoke: GeminiInvoker;

  constructor(invoke: GeminiInvoker = defaultGeminiInvoker) {
    this.invoke = invoke;
  }

  /**
   * Sends the original project request to Google Gemini and returns the raw JSON text
   * along with the model and prompt metadata.
   */
  public async analyzeRequest(originalRequest: string): Promise<GeminiAnalysisRawResult> {
    const config = getGeminiConfig();
    const prompt = buildAnalysisPrompt(originalRequest);

    try {
      const rawText = await this.invoke(prompt, config);

      if (!rawText || rawText.trim().length === 0) {
        throw new AppError(
          502,
          'EMPTY_AI_RESPONSE',
          'AI service returned an empty analysis response. Please try again.'
        );
      }

      return {
        rawText,
        model: config.model,
        promptVersion: PROMPT_VERSION,
      };
    } catch (error) {
      throw mapGeminiError(error);
    }
  }
}

export const geminiService = new GeminiService();
