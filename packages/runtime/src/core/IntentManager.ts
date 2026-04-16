import type { AgentDescribeResult } from "../shared/index";

export interface Intent {
  type: string;
  params: Record<string, unknown>;
  confidence?: number;
}

/**
 * Agent-agnostic parser: emit free_text; AgentRegistry decides routing.
 */
export async function parseIntent(input: {
  text: string;
  tenantId: string;
}): Promise<Intent> {
  const text = input.text || "";
  return { type: "free_text", params: { text }, confidence: 0.5 };
}

/**
 * IntentManager - Pure intent matching and orchestration module
 * 
 * STRICT RULES:
 * - ONLY performs intent matching and orchestration between modules
 * - NO validation (ValidationEngine handles this)
 * - NO negotiation (NegotiationEngine handles this)
 * - NO logging (AuditLogger handles this at higher levels)
 * - NO state updates (StateManager handles this)
 * - Coordinates between ValidationEngine, NegotiationEngine, and ExecutionEngine
 */



/**
 * Agent plugin interface
 */
export interface AgentPlugin {
  id?: string;
  describe?: (
    action: string,
    options?: {
      intent: Intent;
      context?: Record<string, unknown>;
    }
  ) => Promise<AgentDescribeResult | null | undefined> | AgentDescribeResult | null | undefined;
}

/**
 * IntentManager class for pure intent orchestration
 */
export class IntentManager {
  /**
   * Normalizes an intent to ensure it has the required structure
   */
  normalizeIntent(intent: Intent): Intent {
    if (!intent || typeof intent !== "object") {
      throw new TypeError("Intent must be an object");
    }
    if (!intent.type || typeof intent.type !== "string") {
      throw new TypeError("Intent must include a string type");
    }
    const params = intent.params && typeof intent.params === "object" ? intent.params : {};
    return {
      ...intent,
      params,
    };
  }

  /**
   * Gets agent schema for an intent
   */
  async getAgentSchema(intent: Intent, agent: AgentPlugin | null | undefined): Promise<AgentDescribeResult | null> {
    if (!agent || typeof agent.describe !== "function") {
      return null;
    }

    try {
      const schema = await agent.describe(intent.type, { intent });
      return schema || null;
    } catch (error) {
      // Return null on schema retrieval failure
      return null;
    }
  }

  /**
   * Extracts schema information for ValidationEngine and NegotiationEngine
   */
  extractSchemaInfo(schema: AgentDescribeResult | null): {
    requiredFields: string[];
    optionalFields: string[];
    fieldPrompts: Record<string, string>;
    schemaHints: Record<string, { type?: string; description?: string }>;
  } {
    const requiredFields: string[] = [];
    const optionalFields: string[] = [];
    const fieldPrompts: Record<string, string> = {};
    const schemaHints: Record<string, { type?: string; description?: string }> = {};

    if (!schema) {
      return { requiredFields, optionalFields, fieldPrompts, schemaHints };
    }

    // Extract required fields
    if (schema.required) {
      for (const key of schema.required) {
        if (typeof key === "string" && key.trim().length > 0) {
          requiredFields.push(key);
        }
      }
    }

    // Extract optional fields
    if (schema.optional) {
      for (const key of schema.optional) {
        if (typeof key === "string" && key.trim().length > 0) {
          optionalFields.push(key);
        }
      }
    }

    // Extract parameter information
    if (schema.parameters) {
      for (const [key, descriptor] of Object.entries(schema.parameters)) {
        if (descriptor?.required) {
          requiredFields.push(key);
        } else {
          optionalFields.push(key);
        }

        if (descriptor?.prompt) {
          fieldPrompts[key] = descriptor.prompt;
        }

        schemaHints[key] = {
          type: descriptor?.type,
          description: descriptor?.description,
        };
      }
    }

    return { requiredFields, optionalFields, fieldPrompts, schemaHints };
  }
}

// Export default instance
export const intentManager = new IntentManager();

/**
 * Result of intent completion process
 */
export interface IntentCompletionResult {
  status: "incomplete" | "complete";
  intent: Intent;
  missing: string[];
  schema?: AgentDescribeResult | null;
}



export default intentManager;
