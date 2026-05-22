import { LLMService } from "../llm/index";
import { logger } from "../shared/index";

export type LLMContext = {
  providerId?: string;
  modelId?: string;
  apiKey?: string;
  /** @deprecated Use apiKey */
  openaiApiKey?: string;
  /** @deprecated Use modelId */
  openaiModel?: string;
  /** Extra instructions appended to the orchestrator's base system prompt. */
  systemPromptSuffix?: string;
};

/**
 * NegotiationEngine - Pure negotiation and parameter extraction module
 * 
 * STRICT RULES:
 * - ONLY performs negotiation logic and LLM-based parameter extraction
 * - NO logging (AuditLogger handles this at higher levels)
 * - NO state updates (StateManager handles this)
 * - NO validation (ValidationEngine handles this)
 * - NO execution (ExecutionEngine handles this)
 * - Returns extracted parameters or null, never throws for extraction failures
 */
export class NegotiationEngine {
  /**
   * Orchestrates the negotiation process: enrichment -> coercion -> missing check
   */
  async negotiate(
    payload: Record<string, unknown>,
    schemaInfo: {
      requiredFields: string[];
      optionalFields: string[];
      schemaHints: Record<string, { type?: string; description?: string }>;
    },
    ctx?: LLMContext
  ): Promise<{ payload: Record<string, unknown>; missing: string[] }> {
    const { requiredFields, optionalFields, schemaHints } = schemaInfo;
    let currentPayload = { ...payload };

    logger.debug(`[NegotiationEngine] Negotiating params. Required: [${requiredFields.join(', ')}]`);

    // 1. Enrich from text (if LLM available and needed)
    const apiKey = ctx?.apiKey || ctx?.openaiApiKey;
    if (apiKey && requiredFields.length > 0) {
      const enrichResult = await this.enrichPayloadFromText(
        currentPayload,
        [...requiredFields, ...optionalFields],
        ctx
      );
      if (enrichResult.enriched) {
        logger.debug(`[NegotiationEngine] Payload enriched via LLM`, { enriched: enrichResult.payload });
        currentPayload = enrichResult.payload;
      }
    }

    // 2. Coerce types
    const coercionResult = this.coerceParamsBySchema(currentPayload, schemaHints);
    if (coercionResult.coerced.length > 0) {
      logger.debug(`[NegotiationEngine] Coerced params: ${coercionResult.coerced.join(', ')}`);
      currentPayload = coercionResult.payload;
    }

    // 3. Check missing
    const missingResult = this.negotiateMissingFields(currentPayload, requiredFields);

    if (missingResult.missing.length > 0) {
      logger.debug(`[NegotiationEngine] Missing fields: ${missingResult.missing.join(', ')}`);
    }

    return {
      payload: currentPayload,
      missing: missingResult.missing
    };
  }

  /**
   * Extracts parameters from natural language text using LLM
   * Agent-agnostic, schema-driven extraction of parameters from natural language text.
   * Returns a partial map of fields when confidently present; otherwise null.
   */
  async extractParamsFromText(
    text: string,
    paramNames: string[],
    ctx?: LLMContext
  ): Promise<Record<string, unknown> | null> {
    try {
      if (!text || !Array.isArray(paramNames) || paramNames.length === 0) return null;

      const providerId = ctx?.providerId || 'openai';
      const apiKey = ctx?.apiKey || ctx?.openaiApiKey;
      const model = ctx?.modelId || ctx?.openaiModel || (providerId === 'openai' ? "gpt-4o-mini" : undefined);

      if (!apiKey) return null;

      const client = LLMService.createFromConfig(providerId, { apiKey, model });
      const system = [
        "You extract structured parameters from natural language text for a modular agent system.",
        "Return ONLY a JSON object with any of these known keys when confidently present:",
        JSON.stringify(paramNames),
        "Do not invent values. Use null if absent. No prose, only JSON.",
      ].join("\n");

      const res = await client.generate({
        model,
        prompt: text,
        systemPrompt: system,
        outputSchema: paramNames.reduce((acc, name) => {
          acc[name] = { type: "string" }; // Best effort without full schema
          return acc;
        }, {} as Record<string, unknown>)
      });

      const raw = res.content || JSON.stringify(res.data) || "{}";
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch (e) {
      // Return null on extraction failure instead of logging
      return null;
    }
  }

  /**
   * Negotiates missing fields by determining what's required vs what's provided
   * Returns list of missing required fields and a prompt for user
   */
  negotiateMissingFields(
    payload: Record<string, unknown>,
    requiredFields: string[]
  ): { missing: string[] } {
    const missing: string[] = [];

    // Check which required fields are missing
    for (const field of requiredFields) {
      const value = payload?.[field];
      if (!this.isValueProvided(value)) {
        missing.push(field);
      }
    }

    return { missing };
  }

  /**
   * Uses AI to infer required parameters when agent schema is not available
   */
  async autoDescribeWithAI(
    intentType: string,
    knownParams: Record<string, unknown>,
    ctx?: LLMContext
  ): Promise<{ required: string[]; optional: string[] } | null> {
    const providerId = ctx?.providerId || 'openai';
    const apiKey = ctx?.apiKey || ctx?.openaiApiKey;
    const model = ctx?.modelId || ctx?.openaiModel || (providerId === 'openai' ? "gpt-4o-mini" : undefined);

    if (!apiKey) return null;
    const client = LLMService.createFromConfig(providerId, { apiKey, model });

    const systemPrompt =
      "You are an assistant that infers required fields for business intents executed by modular agents. " +
      "Always respond with JSON containing keys: required (string array), optional (string array), prompt (string).";

    const userPrompt = [
      `Intent type: ${intentType}`,
      `Known parameters: ${JSON.stringify(knownParams, null, 2)}`,
      "Infer what additional parameters are typically required to perform this intent.",
      "Only include fields that are likely needed to execute the action successfully.",
    ].join("\n");

    try {
      const response = await client.generate({
        prompt: userPrompt,
        systemPrompt: systemPrompt,
        outputSchema: {
          type: "object",
          properties: {
            required: { type: "array", items: { type: "string" } },
            optional: { type: "array", items: { type: "string" } },
            prompt: { type: "string" }
          }
        }
      });

      const parsed = response.data || (response.content ? JSON.parse(response.content) : null);
      const required = Array.isArray(parsed?.required)
        ? parsed.required.filter((item: unknown) => typeof item === "string")
        : [];
      const optional = Array.isArray(parsed?.optional)
        ? parsed.optional.filter((item: unknown) => typeof item === "string")
        : [];

      return {
        required,
        optional
      };
    } catch (error) {
      // Return null on AI inference failure
      return null;
    }
  }

  /**
   * Enriches payload by extracting parameters from text field using LLM
   */
  async enrichPayloadFromText(
    payload: Record<string, unknown>,
    paramNames: string[],
    ctx?: LLMContext
  ): Promise<{ enriched: boolean; payload: Record<string, unknown> }> {
    // Check if payload has only text field
    const hasOnlyText =
      payload &&
      typeof payload.text === "string" &&
      Object.keys(payload).length === 1;

    if (!hasOnlyText || paramNames.length === 0) {
      return { enriched: false, payload };
    }

    const extracted = await this.extractParamsFromText(payload.text as string, paramNames, ctx);
    if (!extracted || Object.keys(extracted).length === 0) {
      return { enriched: false, payload };
    }

    // Merge extracted parameters with existing payload
    const enrichedPayload = { ...payload };
    let enriched = false;

    for (const [key, value] of Object.entries(extracted)) {
      if (value !== undefined && value !== null && !this.isValueProvided(enrichedPayload[key])) {
        enrichedPayload[key] = value;
        enriched = true;
      }
    }

    return { enriched, payload: enrichedPayload };
  }

  /**
   * Coerces parameter types based on schema hints
   */
  coerceParamsBySchema(
    payload: Record<string, unknown>,
    schemaHints: Record<string, { type?: string; description?: string }>
  ): { coerced: string[]; payload: Record<string, unknown> } {
    const coerced: string[] = [];
    const coercedPayload = { ...payload };

    for (const [key, hints] of Object.entries(schemaHints)) {
      const expectedType = hints.type;
      const mentionsNumber = typeof hints.description === "string" && /\bnumber\b/i.test(hints.description);
      const shouldBeNumber = expectedType === "number" || mentionsNumber;

      if (!shouldBeNumber) continue;

      const value = coercedPayload[key];
      if (typeof value === "number") continue;

      if (typeof value === "string") {
        const parsed = this.parseNumber(value);
        if (parsed !== null) {
          coercedPayload[key] = parsed;
          coerced.push(key);
        }
      }
    }

    return { coerced, payload: coercedPayload };
  }

  /**
   * Checks if a value is provided (not null, undefined, or empty string)
   */
  private isValueProvided(value: unknown): boolean {
    if (value === null || value === undefined) return false;
    if (typeof value === "string") return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length > 0;
    return true;
  }

  /**
   * Parses numeric strings with various formats
   */
  private parseNumber(value: string): number | null {
    // Remove non-numeric characters except dots, commas, and minus
    let cleaned = value.trim().replace(/[^0-9.,-]/g, "");

    // Handle European format (1.234,56 -> 1234.56)
    if (cleaned.includes(",") && !cleaned.includes(".")) {
      cleaned = cleaned.replace(/,/g, ".");
    } else if (cleaned.includes(",") && cleaned.includes(".")) {
      // Assume comma is thousands separator
      cleaned = cleaned.replace(/,/g, "");
    }

    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? null : parsed;
  }

  /**
   * Creates OpenAI client if API key is available
   * @deprecated Use LLMService instead
   */
  private createOpenAIClient(_explicitKey?: string): unknown {
    return null; // No longer used
  }
}

// Export default instance and legacy function for backward compatibility
export const negotiationEngine = new NegotiationEngine();

/**
 * Legacy function for backward compatibility
 * @deprecated Use NegotiationEngine class instead
 */
export async function extractParamsFromText(
  text: string,
  paramNames: string[],
  ctx?: LLMContext
): Promise<Record<string, unknown> | null> {
  return negotiationEngine.extractParamsFromText(text, paramNames, ctx);
}

export default negotiationEngine;
