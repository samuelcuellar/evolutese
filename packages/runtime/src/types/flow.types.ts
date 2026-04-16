/**
 * Unified flow step format.
 *
 * action resolution order:
 *   1. "agent.action"  → cross-agent call
 *   2. "llm" / "llm.*" → LLM connector
 *   3. local action id  → action defined in this agent's actions:
 *   4. connector name   → direct connector call
 *
 * Output of step `id` is accessible in subsequent steps as {{id.field}}.
 */
export interface FlowStep {
  id: string;
  action: string;
  description?: string;
  params?: Record<string, any>;
  /** Expression that must be true for the step to run. Skipped (not failed) if false. */
  condition?: string;
  /** Explicit next step id. Overrides sequential order. */
  next?: string;
  continue_on_error?: boolean;
}

export interface AgentFlow {
  description?: string;
  steps: FlowStep[];
}
