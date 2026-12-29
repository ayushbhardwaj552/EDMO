import { env } from '../../config/env.js';
import { TemplateGenerator } from './TemplateGenerator.js';
import { GeminiGenerator } from './GeminiGenerator.js';

/**
 * Factory returning the active TextGenerator implementation.
 * Google Gemini (@google/genai) is the exclusive external AI provider.
 * TemplateGenerator is kept as the mandatory offline fallback.
 */
export function createTextGenerator(requestedProvider = env.textGeneratorProvider) {
  const provider = (requestedProvider || 'auto').toLowerCase();

  if (provider === 'template') {
    return new TemplateGenerator();
  }

  if (provider === 'gemini') {
    return new GeminiGenerator();
  }

  // 'auto': use GeminiGenerator when GEMINI_API_KEY is configured, otherwise TemplateGenerator
  const gemini = new GeminiGenerator();
  return gemini.isConfigured() ? gemini : new TemplateGenerator();
}

export function getGeneratorStatus() {
  const geminiConfigured = Boolean(env.geminiApiKey && env.geminiApiKey.trim().length > 0);
  const configuredMode = (env.textGeneratorProvider || 'auto').toLowerCase();
  const activeProvider =
    configuredMode === 'template'
      ? 'template'
      : geminiConfigured
      ? 'gemini'
      : 'template';

  return {
    configuredMode,
    activeProvider,
    geminiConfigured,
    geminiModel: env.geminiModel,
    offlineFallbackReady: true,
  };
}
