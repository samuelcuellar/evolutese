import path from "path";
import { existsSync } from "fs";
import { EvoluteseClient } from "@evolutese/sdk";

/**
 * Resolve the agents directory from:
 * 1. Explicit --agents-dir flag
 * 2. CWD/agents (SDK default)
 */
export function resolveAgentsDir(agentsDirFlag?: string): string {
  if (agentsDirFlag) {
    const resolved = path.resolve(agentsDirFlag);
    if (!existsSync(resolved)) {
      throw new Error(`Agents directory not found: ${resolved}`);
    }
    return resolved;
  }
  return path.join(process.cwd(), "agents");
}

/**
 * Bootstrap a fully initialized EvoluteseClient, reading LLM config from env.
 * Supports EVOLUTESE_PROVIDER, EVOLUTESE_MODEL, and provider-specific key vars.
 *
 * Call this after dotenv has already been loaded.
 */
export async function createClient(agentsDir?: string): Promise<EvoluteseClient> {
  const provider = process.env["LLM_PROVIDER"];
  const model = process.env["LLM_MODEL"];
  const apiKey = resolveApiKey(provider);

  const client = new EvoluteseClient({
    apiKey,
    provider,
    model,
  });

  // Temporarily override CWD-relative agents path if explicit dir given
  if (agentsDir) {
    const originalCwd = process.cwd();
    process.chdir(path.dirname(agentsDir));
    await client.init();
    process.chdir(originalCwd);
  } else {
    await client.init();
  }

  return client;
}

/** Resolve the API key for a given provider from env vars. */
export function resolveApiKey(provider?: string): string | undefined {
  if (process.env.LLM_API_KEY) return process.env.LLM_API_KEY;

  const keyMap: Record<string, string> = {
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    google: "GOOGLE_API_KEY",
    gemini: "GOOGLE_API_KEY",
  };

  if (provider && keyMap[provider]) {
    return process.env[keyMap[provider]];
  }

  // Fallback: return whichever key is present
  for (const key of Object.values(keyMap)) {
    if (process.env[key]) return process.env[key];
  }

  return undefined;
}

/** Detect which provider API key env var to use for a given provider id. */
export function providerKeyVar(providerId: string): string {
  const map: Record<string, string> = {
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    google: "GOOGLE_API_KEY",
  };
  return map[providerId] ?? `${providerId.toUpperCase()}_API_KEY`;
}

/** Load .env.local then .env from CWD, silently if not found. */
export async function loadEnv(): Promise<void> {
  try {
    const { config } = await import("dotenv");
    const cwd = process.cwd();
    // Prefer .env.local over .env
    const localEnv = path.join(cwd, ".env.local");
    const baseEnv = path.join(cwd, ".env");
    if (existsSync(localEnv)) {
      config({ path: localEnv });
    } else if (existsSync(baseEnv)) {
      config({ path: baseEnv });
    }
  } catch {
    // dotenv not critical — env vars may already be set
  }
}
