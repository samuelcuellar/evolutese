import { AgentFlow } from "./flow.types";
import { IntentUI, IntentPreferredView } from "./intent-ui.types";

export interface AgentParameterDescriptor {
  type?: string;
  description?: string;
  required?: boolean;
  prompt?: string;
  example?: unknown;
  section?: string;
  order?: number;
  component?: string;
  /** For array fields: the properties of each item object */
  items?: Record<string, { type?: string; description?: string }>;
  /** For object fields: the nested properties */
  fields?: Record<string, { type?: string; description?: string }>;
}

export type AgentDescribeSource = "agent" | "ai" | "agent_output";

export interface AgentDescribeResult {
  action: string;
  prompt?: string;
  required: string[];
  optional: string[];
  parameters: Record<string, AgentParameterDescriptor>;
  source: AgentDescribeSource;
}




export interface AgentActionDefinition {
  id: string;
  connector?: string;
  params?: any;
  intent?: string;
  agent?: string;
  action?: string;
  workflow?: any;
}

export interface AgentIntentSchema {
  type?: string;
  description?: string;
  properties?: Record<string, AgentIntentSchema>;
  required?: string[];
  examples?: unknown[];
  enum?: unknown[];
  items?: AgentIntentSchema | AgentIntentSchema[];
  format?: string;
  [key: string]: unknown;
}

export interface AgentValidationRule {
  field: string;
  rule: string;
  message?: string;
  value?: string | number;
}

export interface AgentIntentDefinition {
  name: string;
  type: "llm" | "workflow";
  description?: string;
  prompt?: string;
  input_schema?: AgentIntentSchema;
  output_schema?: AgentIntentSchema;
  next_action?: string;
  /** Reference to a named flow in AgentDefinition.flows */
  flow?: string;
  /** Inline flow steps (alternative to flow reference) */
  steps?: import("./flow.types").FlowStep[];
  preferred_view?: IntentPreferredView;
  example_commands?: string[];
  ui?: IntentUI;
  model?: string;
  temperature?: number;
  max_tokens?: number;
  validation?: AgentValidationRule[];
}


export interface AgentMetadata {
  ownerType: 'system' | 'user' | 'tenant';
  ownerId?: string;
  visibility: 'public' | 'private' | 'tenant';
  status: 'active' | 'draft' | 'archived';
  createdAt?: string;
  updatedAt?: string;
  tags?: string[];
  [key: string]: unknown;
}

export interface AgentDefinition {
  id: string;
  name: string;
  description?: string;
  actions: AgentActionDefinition[];
  intents?: AgentIntentDefinition[];
  flows?: Record<string, AgentFlow>;
  version: string;
  metadata?: AgentMetadata;
  connectors?: string[] | any[]; // Strings or Definitions
  prompts?: Record<string, string>;
}
