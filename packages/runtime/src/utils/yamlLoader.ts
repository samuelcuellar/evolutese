import { promises as fs } from "fs";
import path from "path";
import YAML from "yaml";
import {
  AgentDefinition,
  AgentIntentDefinition
} from "../types/agent.types";


function assertIsAgentDefinition(value: any, filePath: string): AgentDefinition {
  if (!value || typeof value !== "object") {
    throw new Error(`YAML at ${filePath} does not define an agent object`);
  }
  const { id, name, description, actions, intents, flows, version, connectors, prompts } = value as Partial<AgentDefinition> & {
    intents?: unknown;
    flows?: Record<string, any>;
    connectors?: unknown;
    prompts?: Record<string, string>;
  };
  if (typeof name !== "string" || name.trim().length === 0) {
    throw new Error(`Agent definition at ${filePath} is missing a valid 'name' property`);
  }

  // Note: Actions are now optional if just defining intents/flows, but we keep existing validation for now
  // unless we want to relax it. The user didn't ask to change validation rules, just structure.
  // actually, let's keep it robust.

  const normalisedActions = Array.isArray(actions) ? actions.map((action, index) => {
    if (!action || typeof action !== "object") {
      throw new Error(`Action at index ${index} in ${filePath} must be an object`);
    }
    const { id, connector } = action as { id?: unknown; connector?: unknown };
    if (typeof id !== "string" || id.trim().length === 0) {
      throw new Error(`Action at index ${index} in ${filePath} is missing an 'id'`);
    }
    // Connector might be optional if referencing cross-agent, but keeping strict for now.
    if (typeof connector !== "string" || connector.trim().length === 0) {
      // Relaxing this check slightly might be needed for Flow actions, but sticking to existing logic.
      throw new Error(`Action '${id}' in ${filePath} is missing a 'connector'`);
    }
    return { ...action, id: id.trim(), connector: connector.trim() };
  }) : [];

  const actionIds = new Set(normalisedActions.map((action) => action.id));
  if (flows && typeof flows === 'object') {
    Object.keys(flows).forEach(flowId => actionIds.add(flowId));
  }

  // Pre-scan intents to add their names to actionIds so intents can chain to other intents
  if (intents && Array.isArray(intents)) {
    intents.forEach((intent: any) => {
      if (intent && intent.name && typeof intent.name === 'string') {
        actionIds.add(intent.name.trim());
      }
    });
  }

  let normalisedIntents: AgentIntentDefinition[] | undefined;
  if (intents !== undefined) {
    if (!Array.isArray(intents)) {
      throw new Error(`Intents for agent ${name} must be an array`);
    }
    normalisedIntents = intents.map((intent, index) => {
      if (!intent || typeof intent !== "object") {
        throw new Error(`Intent at index ${index} in ${filePath} must be an object`);
      }
      const candidate = intent as Partial<AgentIntentDefinition> & { [key: string]: unknown };
      if (typeof candidate.name !== "string" || candidate.name.trim().length === 0) {
        throw new Error(`Intent at index ${index} in ${filePath} is missing a valid 'name'`);
      }
      if (typeof candidate.type !== "string" || candidate.type.trim().length === 0) {
        throw new Error(`Intent '${candidate.name}' in ${filePath} must specify a 'type'`);
      }
      // Removed prompt_file logic. Prompt must be inline or in prompts dict.
      // We don't enforce presence of 'prompt' here strictly because it might be in 'prompts' dict now.

      if (candidate.next_action && typeof candidate.next_action !== "string") {
        throw new Error(`Intent '${candidate.name}' in ${filePath} has an invalid 'next_action' value`);
      }
      if (
        candidate.input_schema !== undefined &&
        (typeof candidate.input_schema !== "object" || candidate.input_schema === null)
      ) {
        throw new Error(`Intent '${candidate.name}' in ${filePath} must define 'input_schema' as an object`);
      }
      if (
        candidate.output_schema !== undefined &&
        (typeof candidate.output_schema !== "object" || candidate.output_schema === null)
      ) {
        throw new Error(`Intent '${candidate.name}' in ${filePath} must define 'output_schema' as an object`);
      }

      if (candidate.next_action) {
        const normalised = candidate.next_action.startsWith(`${name}.`)
          ? candidate.next_action.slice(name.length + 1)
          : candidate.next_action;
        if (!actionIds.has(normalised)) {
          // Warning or Error? Keeping Error for safety.
          throw new Error(
            `Intent '${candidate.name}' in ${filePath} references unknown next_action '${candidate.next_action}'`
          );
        }
      }
      if (candidate.flow && typeof candidate.flow !== "string") {
        throw new Error(`Intent '${candidate.name}' in ${filePath} has an invalid 'flow' value`);
      }

      return {
        ...candidate,
        name: candidate.name.trim(),
        type: candidate.type.trim(),
        flow: candidate.flow ? candidate.flow.trim() : undefined,
      } as AgentIntentDefinition;
    });
  }

  return {
    id: typeof id === "string" ? id.trim() : undefined,
    name: name.trim(),
    description: typeof description === "string" ? description : undefined,
    actions: normalisedActions,
    intents: normalisedIntents,
    flows,
    version: String(version),
    // Pass through new fields if they exist, though strict type definition might block them.
    // For now, casting to AgentDefinition which might not have them defined in shared/types yet.
    // Use 'as any' safely.
    connectors,
    prompts
  } as any as AgentDefinition;
}

export async function loadYamlFile(filePath: string): Promise<AgentDefinition> {
  const absolutePath = path.isAbsolute(filePath) ? filePath : path.resolve(filePath);
  const raw = await fs.readFile(absolutePath, "utf-8");
  const parsed = YAML.parse(raw);
  // No expansion anymore
  return assertIsAgentDefinition(parsed, absolutePath);
}

export default loadYamlFile;
