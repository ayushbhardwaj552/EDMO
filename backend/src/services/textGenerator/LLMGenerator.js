import { TextGenerator } from './TextGenerator.js';
import { TemplateGenerator } from './TemplateGenerator.js';
import { env } from '../../config/env.js';

/**
 * Optional OpenRouter LLM implementation of TextGenerator.
 * Falls back cleanly to TemplateGenerator on missing keys, timeouts, or parse errors.
 * Never exposes API keys to clients.
 */
export class LLMGenerator extends TextGenerator {
  constructor(options = {}) {
    super('openrouter');
    this.apiKey = options.apiKey ?? env.openRouterApiKey;
    this.model = options.model ?? env.openRouterModel;
    this.baseUrl = options.baseUrl ?? env.openRouterBaseUrl;
    this.timeoutMs = options.timeoutMs ?? 12000;
    this.fallback = new TemplateGenerator();
  }

  isConfigured() {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async fallbackResult(params) {
    const out = await this.fallback.generateAsset(params);
    return { ...out, fallbackUsed: true };
  }

  sanitizeParsedContent(baseline, parsed) {
    const sanitized = { ...baseline };
    for (const [key, baseVal] of Object.entries(baseline)) {
      if (!(key in parsed)) continue;
      const candidate = parsed[key];
      if (key === 'hasEmailConsent' || key === 'fields') {
        // Never allow LLM to strip required consent or break form field structure
        continue;
      }
      if (Array.isArray(baseVal)) {
        if (Array.isArray(candidate) && candidate.every((item) => typeof item === 'string')) {
          sanitized[key] = candidate;
        }
      } else if (typeof baseVal === typeof candidate) {
        sanitized[key] = candidate;
      }
    }
    return sanitized;
  }

  async generateAsset(params) {
    if (!this.isConfigured()) {
      return this.fallbackResult(params);
    }

    const { assetType, brief } = params;
    const templateBaseline = await this.fallback.generateAsset(params);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const prompt = [
        'You are a compliant higher-education admissions marketing copywriter for Connected University.',
        'Generate JSON ONLY matching the exact keys of the provided template example.',
        'Rules:',
        '- Never promise guaranteed admission, scholarships, jobs, employment, salary, or academic outcomes.',
        '- For google_search_ad: headline MUST be <= 30 characters; description MUST be <= 90 characters.',
        '- For registration_form: MUST include hasEmailConsent: true and the emailConsent field.',
        `Asset type: ${assetType}`,
        `Brief: ${JSON.stringify({
          title: brief.title,
          program: brief.program,
          eventType: brief.eventType,
          eventDate: brief.eventDate,
          eventTime: brief.eventTime,
          timeZone: brief.timeZone,
          targetAudience: brief.targetAudience,
        })}`,
        `Template JSON schema example: ${JSON.stringify(templateBaseline.content)}`,
      ].join('\n');

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': env.clientUrl,
          'X-Title': 'EDMO 360 Campaign Planner',
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: 'Respond strictly with valid JSON.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.5,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return this.fallbackResult(params);
      }

      const data = await response.json();
      const raw = data?.choices?.[0]?.message?.content;
      if (!raw) {
        return this.fallbackResult(params);
      }

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return this.fallbackResult(params);
      }

      return {
        title: templateBaseline.title,
        provider: this.providerName,
        fallbackUsed: false,
        content: this.sanitizeParsedContent(templateBaseline.content, parsed),
      };
    } catch {
      // Graceful fallback to offline TemplateGenerator
      return this.fallbackResult(params);
    } finally {
      clearTimeout(timer);
    }
  }
}
