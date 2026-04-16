import { parseAgentDefinition, type AgentDefinition } from "@evolutese/runtime";

export class AgentValidator {
  /**
   * Validates a raw agent definition against the canonical JSON Schema (Zod).
   * Throws a descriptive error listing all issues if invalid.
   * Returns the validated definition cast to AgentDefinition for runtime use.
   */
  validate(raw: unknown, source: string): AgentDefinition {
    const validated = parseAgentDefinition(raw, source);
    // AgentDefinitionSchema is structurally compatible with AgentDefinition.
    // The Zod schema is the stricter source of truth; the cast is safe.
    return validated as unknown as AgentDefinition;
  }
}

export default AgentValidator;
