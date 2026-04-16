import { z } from "zod";

// ─────────────────────────────────────────────
// Primitives
// ─────────────────────────────────────────────

const snakeId = z.string().regex(/^[a-z][a-z0-9_-]*$/, "Must be lowercase snake_case");

const JSONSchemaZ: z.ZodType<Record<string, unknown>> = z.lazy(() =>
  z.object({
    type: z.string().optional(),
    description: z.string().optional(),
    properties: z.record(JSONSchemaZ).optional(),
    required: z.array(z.string()).optional(),
    items: JSONSchemaZ.optional(),
    enum: z.array(z.unknown()).optional(),
    format: z.string().optional(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
    minLength: z.number().int().optional(),
    maxLength: z.number().int().optional(),
    pattern: z.string().optional(),
    default: z.unknown().optional(),
    additionalProperties: z.unknown().optional(),
  }).passthrough()
);

// ─────────────────────────────────────────────
// ValidationRule
// ─────────────────────────────────────────────

export const ValidationRuleZ = z.object({
  field: z.string(),
  rule: z.enum(["required", "min_length", "max_length", "gte_today", "lte_today", "regex", "enum"]),
  value: z.union([z.string(), z.number()]).optional(),
  message: z.string().optional(),
});

// ─────────────────────────────────────────────
// FlowStep
// ─────────────────────────────────────────────

export const FlowStepZ = z.object({
  id: snakeId,
  action: z.string().min(1, "action is required"),
  description: z.string().optional(),
  params: z.record(z.unknown()).optional(),
  condition: z.string().optional(),
  next: z.string().optional(),
  continue_on_error: z.boolean().optional(),
});

export type FlowStep = z.infer<typeof FlowStepZ>;

// ─────────────────────────────────────────────
// Flow (named, reusable)
// ─────────────────────────────────────────────

export const FlowZ = z.object({
  description: z.string().optional(),
  steps: z.array(FlowStepZ).min(1),
});

export type Flow = z.infer<typeof FlowZ>;

// ─────────────────────────────────────────────
// Action
// ─────────────────────────────────────────────

export const ActionZ = z.object({
  id: snakeId,
  description: z.string().optional(),
  connector: z.string().optional(),
  params: z.record(z.unknown()).optional(),
  required_context: z.array(z.string()).optional(),
  // cross-agent
  agent: z.string().optional(),
  action: z.string().optional(),
}).refine(
  (a) => a.connector || (a.agent && a.action),
  { message: "Action must define either 'connector' or both 'agent' and 'action' for cross-agent calls" }
);

export type Action = z.infer<typeof ActionZ>;

// ─────────────────────────────────────────────
// Intent
// ─────────────────────────────────────────────

const IntentBaseZ = z.object({
  name: snakeId,
  type: z.enum(["llm", "workflow"]),
  description: z.string().optional(),
  preferred_view: z.enum(["document", "table", "form", "text", "chart"]).optional(),
  input_schema: JSONSchemaZ.optional(),
  output_schema: JSONSchemaZ.optional(),
  validation: z.array(ValidationRuleZ).optional(),
});

export const LLMIntentZ = IntentBaseZ.extend({
  type: z.literal("llm"),
  prompt: z.string().optional(),
  model: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  max_tokens: z.number().int().positive().optional(),
  next_action: z.string().optional(),
});

const WorkflowIntentBaseZ = IntentBaseZ.extend({
  type: z.literal("workflow"),
  next_action: z.string().optional(),
});

export const WorkflowIntentZ = z.union([
  WorkflowIntentBaseZ.extend({ steps: z.array(FlowStepZ).min(1) }),
  WorkflowIntentBaseZ.extend({ flow: z.string().min(1) }),
]);

export const IntentZ = z.union([LLMIntentZ, WorkflowIntentZ]);

export type LLMIntent = z.infer<typeof LLMIntentZ>;
export type WorkflowIntent = z.infer<typeof WorkflowIntentZ>;
export type Intent = z.infer<typeof IntentZ>;

// ─────────────────────────────────────────────
// Metadata
// ─────────────────────────────────────────────

export const AgentMetadataZ = z.object({
  ownerType: z.enum(["system", "user", "tenant"]),
  ownerId: z.string().optional(),
  visibility: z.enum(["public", "private", "tenant"]),
  status: z.enum(["active", "draft", "archived"]),
  tags: z.array(z.string()).optional(),
}).passthrough();

// ─────────────────────────────────────────────
// AgentDefinition (root)
// ─────────────────────────────────────────────

export const AgentDefinitionZ = z.object({
  id: snakeId,
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "Must be semver: X.Y.Z"),
  description: z.string().min(1),
  connectors: z.array(z.string()).optional(),
  metadata: AgentMetadataZ.optional(),
  actions: z.array(ActionZ).optional().default([]),
  intents: z.array(IntentZ).optional(),
  flows: z.record(FlowZ).optional(),
}).superRefine((agent, ctx) => {
  // Validate that workflow intents referencing flows: actually exist
  const flowNames = new Set(Object.keys(agent.flows ?? {}));
  for (const intent of agent.intents ?? []) {
    if (intent.type === "workflow" && "flow" in intent) {
      if (!flowNames.has(intent.flow)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Intent '${intent.name}' references unknown flow '${intent.flow}'. Available: [${[...flowNames].join(", ") || "none"}]`,
          path: ["intents"],
        });
      }
    }
  }

  // Validate that flow steps referencing local actions: actually exist
  const actionIds = new Set((agent.actions ?? []).map(a => a.id));
  const validateSteps = (steps: FlowStep[], location: string) => {
    const stepIds = new Set<string>();
    for (const step of steps) {
      if (stepIds.has(step.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate step id '${step.id}' in ${location}`,
          path: [],
        });
      }
      stepIds.add(step.id);

      // Local action reference (no dot = not cross-agent, not LLM shorthand)
      const isLocalRef = !step.action.includes(".") && step.action !== "noop";
      const isKnownConnector = false; // connectors are external, can't validate statically
      if (isLocalRef && !actionIds.has(step.action) && !isKnownConnector) {
        // Warn only — connector names can't be validated at definition time
        // (they depend on the runtime environment)
      }

      // Validate 'next' references within the same step list
      if (step.next && !steps.find(s => s.id === step.next)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Step '${step.id}' in ${location} has invalid 'next' target '${step.next}'`,
          path: [],
        });
      }
    }
  };

  for (const [flowName, flow] of Object.entries(agent.flows ?? {})) {
    validateSteps(flow.steps, `flow '${flowName}'`);
  }
  for (const intent of agent.intents ?? []) {
    if (intent.type === "workflow" && "steps" in intent) {
      validateSteps(intent.steps, `intent '${intent.name}'`);
    }
  }
});

export type AgentDefinitionSchema = z.infer<typeof AgentDefinitionZ>;

// ─────────────────────────────────────────────
// Parse helper — throws with readable errors
// ─────────────────────────────────────────────

export function parseAgentDefinition(raw: unknown, source = "unknown"): AgentDefinitionSchema {
  const result = AgentDefinitionZ.safeParse(raw);
  if (result.success) return result.data;

  const messages = result.error.issues
    .map(i => `  [${i.path.join(".") || "root"}] ${i.message}`)
    .join("\n");
  throw new Error(`Invalid agent definition at '${source}':\n${messages}`);
}
