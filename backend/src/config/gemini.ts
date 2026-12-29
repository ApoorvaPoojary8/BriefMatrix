import { GoogleGenAI } from '@google/genai';
import { AppError } from '../types/analysis';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 4_096;

export interface GeminiConfig {
  model: string;
  timeoutMs: number;
  maxOutputTokens: number;
}

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Returns non-secret Gemini configuration loaded from environment variables.
 * The API key itself is intentionally excluded from this return object.
 */
export function getGeminiConfig(): GeminiConfig {
  return {
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    timeoutMs: parsePositiveInt(process.env.GEMINI_TIMEOUT_MS, DEFAULT_TIMEOUT_MS),
    maxOutputTokens: parsePositiveInt(
      process.env.GEMINI_MAX_OUTPUT_TOKENS,
      DEFAULT_MAX_OUTPUT_TOKENS
    ),
  };
}

/**
 * Indicates whether a non-empty Gemini API key is configured in the environment
 * without revealing the key value.
 */
export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'your_gemini_api_key_here');
}

/**
 * Returns a lazily initialized singleton GoogleGenAI client.
 * Fails fast with HTTP 503 if GEMINI_API_KEY is missing when an analysis call is attempted.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new AppError(
      503,
      'GEMINI_NOT_CONFIGURED',
      'AI analysis service is not configured. Please set GEMINI_API_KEY on the server.'
    );
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

/**
 * Clears the cached client instance (intended for unit tests only).
 */
export function resetGeminiClient(): void {
  cachedClient = null;
  cachedApiKey = null;
}
