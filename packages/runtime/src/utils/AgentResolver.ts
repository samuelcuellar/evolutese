import type { AgentDescribeResult } from "../shared/index";

export interface AgentResolver {
  getAgent(agentId: string): any | null;
  match(
    text: string,
    context?: any
  ): Promise<{ agentId: string; action: string; confidence: number; params?: Record<string, any> } | null>;
  getAgentConfig(
    agentId: string | undefined
  ): Promise<{
    name?: string;
    description?: string;
    preferredView?: "form" | "rich" | "table";
    intents: Map<
      string,
      {
        name: string;
        description?: string;
        schema?: AgentDescribeResult | null;
        prompt?: string;
        preferredView?: "form" | "rich" | "table";
        outputSchema?: any;
        next_action?: string;
      }
    >;
  } | null>;
  listAgentIds?(): string[];
  listTenantAgentIds?(tenantId: string): Promise<string[]>;
  healthCheck?(): Promise<Record<string, boolean>>;
}

let resolver: AgentResolver | null = null;

export function setAgentResolver(agentResolver: AgentResolver): void {
  resolver = agentResolver;
}

export function getAgentResolver(): AgentResolver {
  if (!resolver) {
    throw new Error("Agent resolver not configured. Call setAgentResolver() with an AgentRegistry implementation.");
  }
  return resolver;
}
