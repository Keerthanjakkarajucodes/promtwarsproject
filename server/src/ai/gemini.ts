import { GoogleGenAI } from '@google/genai';
import { config, aiEnabled } from '../config.js';

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (!client) client = new GoogleGenAI({ apiKey: config.geminiApiKey });
  return client;
}

export interface ImagePart {
  mime: string;
  data: string; // base64
}

export class AiUnavailableError extends Error {}

/** Model that answered the most recent successful call (for the health check). */
export let lastModelUsed: string | null = null;

/**
 * Calls Gemini and parses a JSON response. Retries once on the fallback model.
 * Throws AiUnavailableError when AI is not configured or both attempts fail, so callers can use rule-based fallbacks.
 * Never logs prompts, keys or user content.
 */
export async function generateJson<T>(prompt: string, images: ImagePart[] = [], schema?: unknown): Promise<T> {
  if (!aiEnabled()) throw new AiUnavailableError('AI not configured');
  const parts = [
    ...images.map((img) => ({ inlineData: { mimeType: img.mime, data: img.data } })),
    { text: prompt },
  ];
  const models = [config.geminiModel, config.geminiFallbackModel];
  let lastError: unknown;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.aiTimeoutMs);
    try {
      const res = await getClient().models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          ...(schema ? { responseJsonSchema: schema } : {}),
          temperature: 0.2,
          abortSignal: controller.signal,
        },
      });
      const text = res.text ?? '';
      const parsed = JSON.parse(text) as T;
      lastModelUsed = model;
      return parsed;
    } catch (err) {
      lastError = err;
      console.warn(`[ai] ${model} failed: ${err instanceof Error ? err.name : 'error'}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new AiUnavailableError(lastError instanceof Error ? lastError.message : 'AI failed');
}
