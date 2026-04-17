/**
 * Integration smoke test for the notifications agent (agents/notifications/agent.yml).
 *
 * Bootstraps the runtime with controlled connectors so no external services
 * (SMTP, OpenAI) are required:
 *
 *  - llm  → stub that returns a predictable email body
 *  - mail → simulation mode (built-in, no SMTP_HOST needed)
 *  - db   → InMemoryDataConnector (built-in)
 *
 * These tests catch regressions in:
 *  - YAML parsing / agent loading
 *  - Intent resolution and step sequencing
 *  - Connector contract (params shape passed by the runtime)
 */

import path from "path";
import { AgentRegistry } from "@evolutese/agent-catalog";
import {
  bootstrapRuntime,
  getCoreRuntimeInstance,
  setAgentResolver,
  DatabaseConnector,
  InMemoryDataConnector,
  type AgentResolver,
  type Connector,
} from "@evolutese/runtime";

// ─────────────────────────────────────────────
// Controlled connectors
// ─────────────────────────────────────────────

/** Captures every call so tests can assert on the params the runtime passed. */
const llmCalls: unknown[] = [];
const mailCalls: unknown[] = [];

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
// Bootstrap once for the whole suite
// ─────────────────────────────────────────────

beforeAll(async () => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "info").mockImplementation(() => {});

  const agentsDir = path.join(__dirname, "../agents");
  AgentRegistry.configure({ agentsDir });
  await AgentRegistry.loadFromRegistry();
  setAgentResolver(AgentRegistry as unknown as AgentResolver);

  await bootstrapRuntime({
    connectors: {
      llm:  mockLlmConnector,
      mail: mockMailConnector,
      db:   new DatabaseConnector({ memory: new InMemoryDataConnector() }),
    },
  });
});

beforeEach(() => {
  llmCalls.length = 0;
  mailCalls.length = 0;
});

afterAll(() => {
  (console.log as jest.Mock).mockRestore();
  (console.warn as jest.Mock).mockRestore();
  (console.info as jest.Mock).mockRestore();
});

// ─────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────

describe("notifications agent — YAML loading", () => {
  it("registers the notifications agent", async () => {
    const agent = await AgentRegistry.getAgent("notifications");
    expect(agent).toBeDefined();
    expect(agent!.definition.id).toBe("notifications");
  });

  it("exposes the expected intents", async () => {
    const config = await AgentRegistry.getAgentConfig("notifications");
    expect(config).toBeDefined();
    expect(config!.intents.has("send_welcome_email")).toBe(true);
    expect(config!.intents.has("send_digest")).toBe(true);
  });

  it("exposes the expected actions", async () => {
    const agent = await AgentRegistry.getAgent("notifications");
    const actionIds = agent!.definition.actions!.map((a) => a.id);
    expect(actionIds).toContain("compose_body");
    expect(actionIds).toContain("send_email");
    expect(actionIds).toContain("log_notification");
  });
});

describe("notifications agent — send_welcome_email intent", () => {
  it("executes all steps without throwing", async () => {
    const runtime = getCoreRuntimeInstance()!;
    await expect(
      runtime.executeIntent(
        { agentId: "notifications", intentId: "send_welcome_email", actionId: "send_welcome_email", input: { name: "Alice", email: "alice@test.com" } },
        { tenantId: "test" }
      )
    ).resolves.not.toThrow();
  });

  it("calls the llm connector to compose the email body", async () => {
    const runtime = getCoreRuntimeInstance()!;
    await runtime.executeIntent(
      { agentId: "notifications", intentId: "send_welcome_email", actionId: "send_welcome_email", input: { name: "Bob", email: "bob@test.com" } },
      { tenantId: "test" }
    );

    expect(llmCalls.length).toBeGreaterThanOrEqual(1);
  });

  it("passes the recipient email to the mail connector", async () => {
    const runtime = getCoreRuntimeInstance()!;
    await runtime.executeIntent(
      { agentId: "notifications", intentId: "send_welcome_email", actionId: "send_welcome_email", input: { name: "Carol", email: "carol@test.com" } },
      { tenantId: "test" }
    );

    expect(mailCalls.length).toBeGreaterThanOrEqual(1);
    const mailParams = mailCalls[0] as any;
    expect(mailParams.to).toBe("carol@test.com");
    expect(typeof mailParams.subject).toBe("string");
    expect(typeof mailParams.body).toBe("string");
  });
});
