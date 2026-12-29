import { env } from '../../config/env.js';
import { TemplateGenerator } from './TemplateGenerator.js';
import { LLMGenerator } from './LLMGenerator.js';

/**
 * Factory returning the appropriate TextGenerator implementation.
 * Decouples campaign services from specific AI providers.
 */
export function createTextGenerator(requestedProvider = env.textGeneratorProvider) {
  const provider = (requestedProvider || 'auto').toLowerCase();

  if (provider === 'template') {
    return new TemplateGenerator();
  }

  if (provider === 'openrouter') {
    return new LLMGenerator();
  }

  // 'auto': use LLMGenerator when API key is configured, otherwise TemplateGenerator
  const llm = new LLMGenerator();
  return llm.isConfigured() ? llm : new TemplateGenerator();
}

export function getGeneratorStatus() {
  const llmConfigured = Boolean(env.openRouterApiKey && env.openRouterApiKey.trim().length > 0);
  const configuredMode = (env.textGeneratorProvider || 'auto').toLowerCase();
  const activeProvider =
    configuredMode === 'template'
      ? 'template'
      : llmConfigured
      ? 'openrouter'
      : 'template';

  return {
    configuredMode,
    activeProvider,
    openRouterConfigured: llmConfigured,
    openRouterModel: env.openRouterModel,
    offlineFallbackReady: true,
  };
}
