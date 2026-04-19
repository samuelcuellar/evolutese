import path from "path";
import fs from "fs";
import { Command } from "commander";
import { input, select, confirm } from "@inquirer/prompts";
import chalk from "chalk";
import { stringify } from "yaml";
import { parseAgentDefinition } from "@evolutese/runtime";
import { printSuccess, printError, printInfo } from "../utils/output.js";

// ── Helpers ──────────────────────────────────────────────────────────────────

function resolveAgentsDir(): { agentsDir: string; registryPath: string } | null {
  // app mode: cwd is project root, agents live under backend/
  const appMode = path.join(process.cwd(), "backend", "agents");
  if (fs.existsSync(appMode)) {
    return { agentsDir: appMode, registryPath: path.join(appMode, "registry.json") };
  }
  // headless / integration mode: agents in cwd
  const flat = path.join(process.cwd(), "agents");
  if (fs.existsSync(flat)) {
    return { agentsDir: flat, registryPath: path.join(flat, "registry.json") };
  }
  return null;
}

function readRegistry(registryPath: string): string[] {
  try {
    return JSON.parse(fs.readFileSync(registryPath, "utf-8"));
  } catch {
    return [];
  }
}

function writeRegistry(registryPath: string, entries: string[]): void {
  fs.writeFileSync(registryPath, JSON.stringify(entries, null, 2) + "\n");
}

function snakeCase(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

// ── Intent builders ───────────────────────────────────────────────────────────

async function buildLLMIntent(intentName: string): Promise<Record<string, unknown>> {
  const prompt = await input({
    message: "System prompt for this intent:",
    default: `You are a helpful assistant. Process the user request for ${intentName}.`,
  });

  const addFields = await confirm({ message: "Add input fields?", default: true });
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  if (addFields) {
    let more = true;
    while (more) {
      const fieldName = await input({ message: "Field name (snake_case):" });
      if (!fieldName) break;
      const fieldType = await select({
        message: `Type for '${fieldName}':`,
        choices: [
          { value: "string",  name: "string" },
          { value: "number",  name: "number" },
          { value: "boolean", name: "boolean" },
        ],
      });
      const fieldDesc = await input({ message: `Description for '${fieldName}':`, default: "" });
      const isRequired = await confirm({ message: `Is '${fieldName}' required?`, default: true });

      properties[fieldName] = { type: fieldType, ...(fieldDesc ? { description: fieldDesc } : {}) };
      if (isRequired) required.push(fieldName);

      more = await confirm({ message: "Add another field?", default: false });
    }
  }

  const intent: Record<string, unknown> = {
    name: intentName,
    type: "llm",
    description: `Handle ${intentName.replace(/_/g, " ")} requests`,
    prompt,
  };

  if (Object.keys(properties).length > 0) {
    intent.input_schema = {
      type: "object",
      properties,
      ...(required.length > 0 ? { required } : {}),
    };
  }

  return intent;
}

async function buildWorkflowIntent(
  intentName: string,
  actions: string[]
): Promise<Record<string, unknown>> {
  const steps: Record<string, unknown>[] = [];
  let more = true;

  printInfo("Define workflow steps (at least one required):");

  while (more) {
    const stepId = await input({
      message: `Step id (snake_case):`,
      default: steps.length === 0 ? `step_${intentName}` : `step_${steps.length + 1}`,
    });

    let action: string;
    if (actions.length > 0) {
      const choice = await select({
        message: "Action for this step:",
        choices: [
          ...actions.map((a) => ({ value: a, name: a })),
          { value: "__custom__", name: "Enter manually" },
        ],
      });
      action = choice === "__custom__"
        ? await input({ message: "Action id (e.g. connector or agent.intent):" })
        : choice;
    } else {
      action = await input({ message: "Action id (e.g. mongo, llm, agent.intent):" });
    }

    steps.push({ id: snakeCase(stepId), action });

    if (steps.length >= 1) {
      more = await confirm({ message: "Add another step?", default: false });
    }
  }

  return {
    name: intentName,
    type: "workflow",
    description: `Execute ${intentName.replace(/_/g, " ")} workflow`,
    steps,
  };
}

// ── Main command ──────────────────────────────────────────────────────────────

export function registerAgentCommand(program: Command): void {
  const agent = program.command("agent").description("Agent management commands");

  agent
    .command("new")
    .description("Scaffold a new agent definition")
    .action(async () => {
      const resolved = resolveAgentsDir();
      if (!resolved) {
        printError(
          "No agents directory found. Run from your project root (must have agents/ or backend/agents/)."
        );
        process.exit(1);
      }
      const { agentsDir, registryPath } = resolved;

      console.log();
      printInfo("Creating a new agent\n");

      // ── Basic info ────────────────────────────────────────────────────────
      const rawId = await input({ message: "Agent id (snake_case):" });
      const id = snakeCase(rawId);
      if (!id) { printError("Agent id is required."); process.exit(1); }

      const agentDir = path.join(agentsDir, id);
      if (fs.existsSync(agentDir)) {
        printError(`Agent '${id}' already exists at ${path.relative(process.cwd(), agentDir)}`);
        process.exit(1);
      }

      const name = await input({ message: "Display name:", default: id.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) });
      const description = await input({ message: "Description:" });
      const version = await input({ message: "Version:", default: "1.0.0" });

      // ── Actions ───────────────────────────────────────────────────────────
      const actions: { id: string; connector?: string }[] = [];
      const addActions = await confirm({ message: "Define actions (connectors)?", default: true });
      if (addActions) {
        let more = true;
        while (more) {
          const actionId = await input({ message: "Action id:" });
          const connector = await input({ message: `Connector for '${actionId}' (e.g. mongo, llm, mail):` });
          actions.push({ id: snakeCase(actionId), connector });
          more = await confirm({ message: "Add another action?", default: false });
        }
      }

      // ── Intents ───────────────────────────────────────────────────────────
      const intents: Record<string, unknown>[] = [];
      let moreIntents = true;
      printInfo("\nDefine intents (at least one recommended):");

      while (moreIntents) {
        const rawIntentName = await input({
          message: `Intent name (snake_case):`,
          default: intents.length === 0 ? "run" : undefined,
        });
        const intentName = snakeCase(rawIntentName);

        const intentType = await select({
          message: "Intent type:",
          choices: [
            { value: "llm",      name: "llm      — natural language, calls an LLM" },
            { value: "workflow", name: "workflow — deterministic steps / connector calls" },
          ],
        });

        const intent = intentType === "llm"
          ? await buildLLMIntent(intentName)
          : await buildWorkflowIntent(intentName, actions.map(a => a.id));

        intents.push(intent);
        moreIntents = await confirm({ message: "Add another intent?", default: false });
      }

      // ── Assemble & validate ───────────────────────────────────────────────
      const definition: Record<string, unknown> = {
        id,
        name,
        description,
        version,
        metadata: { ownerType: "system", visibility: "public", status: "draft" },
        ...(actions.length > 0 ? { actions } : {}),
        intents,
      };

      try {
        parseAgentDefinition(definition, id);
      } catch (err: unknown) {
        printError("Definition failed validation:\n" + (err instanceof Error ? err.message : String(err)));
        process.exit(1);
      }

      // ── Write files ───────────────────────────────────────────────────────
      fs.mkdirSync(agentDir, { recursive: true });
      const yamlContent = stringify(definition, { lineWidth: 120 });
      fs.writeFileSync(path.join(agentDir, "agent.yml"), yamlContent);

      // Update registry
      const registry = readRegistry(registryPath);
      const entry = `${id}/agent.yml`;
      if (!registry.includes(entry)) {
        registry.push(entry);
        writeRegistry(registryPath, registry);
      }

      console.log();
      printSuccess(`Created ${chalk.cyan(path.relative(process.cwd(), path.join(agentDir, "agent.yml")))}`);
      printSuccess(`Registered in ${chalk.cyan(path.relative(process.cwd(), registryPath))}`);
      console.log();
      console.log(`  Next: ${chalk.cyan(`evolutese validate ${path.relative(process.cwd(), path.join(agentDir, "agent.yml"))}`)}`);
      console.log();
    });
}
