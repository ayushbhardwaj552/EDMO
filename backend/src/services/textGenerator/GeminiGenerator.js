import { GoogleGenAI } from '@google/genai';
import { TextGenerator } from './TextGenerator.js';
import { TemplateGenerator } from './TemplateGenerator.js';
import { env } from '../../config/env.js';

/**
 * Official Google Gemini implementation of TextGenerator using @google/genai.
 * - Reads GEMINI_API_KEY and GEMINI_MODEL strictly from server environment.
 * - Handles timeouts, HTTP 429 rate limits, quota errors, and invalid JSON.
 * - Always falls back transparently to TemplateGenerator (provider: 'template',
 *   fallbackUsed: true) — never pretends fallback output came from Gemini.
 */
export class GeminiGenerator extends TextGenerator {
  constructor(options = {}) {
    super('gemini');
    this.apiKey = options.apiKey ?? env.geminiApiKey;
    this.model = options.model ?? env.geminiModel;
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.fallback = new TemplateGenerator();
    this.client = options.client ?? (this.isConfigured() ? new GoogleGenAI({ apiKey: this.apiKey }) : null);
  }

  isConfigured() {
    return Boolean(this.apiKey && String(this.apiKey).trim().length > 0);
  }

  classifyError(err) {
    const status = err?.status || err?.code || err?.response?.status;
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('timeout') || msg.includes('abort')) return 'timeout';
    if (status === 429 || msg.includes('rate limit') || msg.includes('resource_exhausted') || msg.includes('quota')) {
      return 'rate_limit_or_quota';
    }
    if (status === 401 || status === 403 || msg.includes('api key') || msg.includes('unauthorized')) {
      return 'auth_error';
    }
    return 'api_error';
  }

  async callWithTimeout(promise) {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`Gemini request timed out after ${this.timeoutMs}ms`);
        err.code = 'ETIMEDOUT';
        reject(err);
      }, this.timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      clearTimeout(timer);
    }
  }

  async fallbackResult(params, reason) {
    const out = await this.fallback.generateAsset(params);
    return {
      ...out,
      provider: 'template',
      fallbackUsed: true,
      fallbackReason: reason,
    };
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

  extractJsonText(response) {
    if (!response) return '';
    if (typeof response.text === 'string') return response.text;
    const parts = response?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      return parts.map((p) => p.text || '').join('');
    }
    return '';
  }

  async generateAsset(params) {
    if (!this.isConfigured() || !this.client) {
      return this.fallbackResult(params, 'missing_api_key');
    }

    const { assetType, brief } = params;
    const templateBaseline = await this.fallback.generateAsset(params);

    try {
      const prompt = [
        'You are a compliant higher-education admissions marketing copywriter for Connected University.',
        'Generate valid JSON ONLY matching the exact keys and types of the provided template example.',
        'Strict compliance rules:',
        '- Never promise guaranteed admission, acceptance, scholarships, jobs, employment, placement, salary, or academic outcomes.',
        '- For google_search_ad: headline MUST be <= 30 characters; description MUST be <= 90 characters.',
        '- For registration_form: keep email marketing consent wording clear and truthful.',
        '- Do not include markdown fences or commentary; return raw JSON only.',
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

      const response = await this.callWithTimeout(
        this.client.models.generateContent({
          model: this.model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.5,
          },
        })
      );

      const raw = this.extractJsonText(response).trim();
      if (!raw) {
        return this.fallbackResult(params, 'empty_response');
      }

      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return this.fallbackResult(params, 'invalid_json_shape');
      }

      return {
        title: templateBaseline.title,
        provider: this.providerName,
        fallbackUsed: false,
        content: this.sanitizeParsedContent(templateBaseline.content, parsed),
      };
    } catch (err) {
      return this.fallbackResult(params, this.classifyError(err));
    }
  }

  /**
   * Optional Gemini enrichment for channel recommendation explanations & audiences.
   * Returns { reasonsByChannel: Map<channelKey, { reason, targetAudience }>, provider, fallbackUsed }
   */
  async enrichRecommendations(brief, recommendations) {
    if (!this.isConfigured() || !this.client) {
      return { enriched: null, provider: 'template', fallbackUsed: true, fallbackReason: 'missing_api_key' };
    }

    try {
      const prompt = [
        'You are a higher-education admissions media strategist for Connected University.',
        'For each channel below, return JSON ONLY as an object mapping channelKey to { "reason": string, "targetAudience": string }.',
        'Keep each reason concise (1 sentence, under 180 chars) and compliant (no outcome/admission guarantees).',
        `Brief: ${JSON.stringify({
          title: brief.title,
          program: brief.program,
          eventType: brief.eventType,
          targetAudience: brief.targetAudience,
          totalBudget: brief.totalBudget,
          registrationGoal: brief.registrationGoal,
        })}`,
        `Channels: ${JSON.stringify(recommendations.map((r) => ({ channelKey: r.channelKey, channelName: r.channelName, isPaid: r.isPaid })))}`,
      ].join('\n');

      const response = await this.callWithTimeout(
        this.client.models.generateContent({
          model: this.model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        })
      );

      const raw = this.extractJsonText(response).trim();
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { enriched: null, provider: 'template', fallbackUsed: true, fallbackReason: 'invalid_json_shape' };
      }

      return {
        enriched: parsed,
        provider: this.providerName,
        fallbackUsed: false,
      };
    } catch (err) {
      return {
        enriched: null,
        provider: 'template',
        fallbackUsed: true,
        fallbackReason: this.classifyError(err),
      };
    }
  }
}
