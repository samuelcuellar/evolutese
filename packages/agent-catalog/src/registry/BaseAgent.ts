import type { AgentDescribeResult } from "../types";
import {
  jsonSchemaToDescribe,
  AgentDefinition,
  AgentActionDefinition,
  AgentIntentDefinition,
} from "@evolutese/runtime";

interface Intent {
  type: string;
  params: Record<string, any>;
}

export class BaseAgent {
  readonly definition: AgentDefinition;
  private intentMap = new Map<string, AgentIntentDefinition>();

  constructor(definition: AgentDefinition) {
    this.definition = definition;
    if (Array.isArray(definition.intents)) {
      for (const intent of definition.intents) {
        if (intent?.name) {
          this.intentMap.set(intent.name, intent);
        }
      }
    }
  }

  get id(): string {
    return this.definition.id || this.definition.name;
  }

  get version(): string {
    return String(this.definition.version);
  }

  listActions(): AgentActionDefinition[] {
    return [...this.definition.actions];
  }

  getActionById(actionId: string): AgentActionDefinition | undefined {
    return this.definition.actions.find((action) => action.id === actionId);
  }

  listIntents(): AgentIntentDefinition[] {
    return Array.from(this.intentMap.values());
  }

  getIntentByName(intentName: string): AgentIntentDefinition | undefined {
    return this.intentMap.get(intentName);
  }

  async describe(
    action: string,
    _options?: { intent: Intent; context?: unknown }
  ): Promise<AgentDescribeResult | null> {
    const normalisedId = this.normaliseActionId(action);
    const actionDef = this.getActionById(normalisedId);
    if (!actionDef) {
      const intentDef = this.getIntentByName(normalisedId);
      if (!intentDef) {
        return null;
      }
      const schema = this.buildSchemaForIntent(intentDef);
      return {
        action: `${this.id}.${intentDef.name}`,
        prompt: intentDef.description ?? this.definition.description,
        required: schema?.required ?? [],
        optional: schema?.optional ?? [],
        parameters: schema?.parameters ?? {},
        source: "agent",
      };
    }

    return {
      action: `${this.id}.${normalisedId}`,
      prompt: this.definition.description,
      required: [],
      optional: [],
      parameters: {},
      source: "agent",
    };
  }

  async match(_text: string, _context?: unknown): Promise<null> {
    return null;
  }

  private normaliseActionId(actionId: string): string {
    if (actionId.startsWith(`${this.id}.`)) {
      return actionId.slice(this.id.length + 1);
    }
    return actionId;
  }

  private buildSchemaForIntent(intent: AgentIntentDefinition): AgentDescribeResult | null {
    const action = `${this.id}.${intent.name}`;
    return jsonSchemaToDescribe(action, intent.input_schema, intent.description ?? this.definition.description, "agent");
  }
}

export default BaseAgent;
