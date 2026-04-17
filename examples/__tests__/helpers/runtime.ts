/**
 * Shared test runtime setup.
 *
 * Bootstraps the Evolutese runtime with controlled connectors so no external
 * services (OpenAI, SMTP) are needed in tests. Returns a pre-initialised
 * EvoluteseClient that skips client.init() — the runtime is already up.
 *
 * All connector boundaries are controlled:
 *   llm  → stub returning a predictable string
 *   mail → stub capturing sent messages
 *   db   → real DatabaseConnector + InMemoryDataConnector
 */

import path from "path";
import { AgentRegistry } from "@evolutese/agent-catalog";
import {
  bootstrapRuntime,
  setAgentResolver,
  DatabaseConnector,
  InMemoryDataConnector,
  type AgentResolver,
  type Connector,
} from "@evolutese/runtime";
import { EvoluteseClient } from "@evolutese/sdk";

export const AGENTS_DIR = path.join(__dirname, "../../agents");

// ─────────────────────────────────────────────
// Captured calls — reset between tests
// ─────────────────────────────────────────────

export const llmCalls: unknown[] = [];
export const mailCalls: unknown[] = [];

const mockLlmConnector: Connector = {
  async execute(params) {
    llmCalls.push(params);
    return { body: "Hi there, welcome to Evolutese! Your account is ready." };
  },
};

const mockMailConnector: Connector = {
  async execute(params) {
    mailCalls.push(params);
    return { status: "simulated", to: (params as any).to };
  },
};

// ─────────────────────────────────────────────
// Bootstrap (call once per test suite via beforeAll)
// ─────────────────────────────────────────────

let initialised = false;

export async function setupRuntime(): Promise<void> {
  if (initialised) return;
  initialised = true;

  AgentRegistry.configure({ agentsDir: AGENTS_DIR });
  await AgentRegistry.loadFromRegistry();
  setAgentResolver(AgentRegistry as unknown as AgentResolver);

  await bootstrapRuntime({
    connectors: {
      llm:  mockLlmConnector,
      mail: mockMailConnector,
      db:   new DatabaseConnector({ memory: new InMemoryDataConnector() }),
    },
  });
}

/**
 * Returns a EvoluteseClient that uses the already-bootstrapped runtime.
 * Do NOT call client.init() — the runtime is ready.
 */
export function createTestClient(): EvoluteseClient {
  return new EvoluteseClient({
    provider: "openai",
    model:    "gpt-4o-mini",
    apiKey:   "test-key",
  });
}

export function resetCalls(): void {
  llmCalls.length = 0;
  mailCalls.length = 0;
}
