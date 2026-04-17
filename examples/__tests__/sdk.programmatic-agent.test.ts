/**
 * Tests for programmatic agent definition (no YAML).
 *
 * Covers the three patterns exposed in 05-programmatic-agent.example.ts:
 *
 *  Pattern A — defineAgent() fluent builder + runAgent()
 *  Pattern B — registerAgent() persistent registration + execute()
 *  Pattern C — inline AgentDefinition object + runAgent()
 *
 * The runtime is bootstrapped once with stub connectors (same helpers used
 * by the other SDK tests) so no YAML files or external services are needed.
 */

import { setupRuntime, createTestClient, resetCalls } from "./helpers/runtime";
import { defineAgent, type AgentDefinition } from "@evolutese/sdk";

// ── Setup ────────────────────────────────────────────────────────────────────

beforeAll(async () => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "info").mockImplementation(() => {});
  await setupRuntime();
});

afterAll(() => {
  (console.log as jest.Mock).mockRestore();
  (console.warn as jest.Mock).mockRestore();
  (console.info as jest.Mock).mockRestore();
  jest.restoreAllMocks();
});

beforeEach(resetCalls);

// ── Shared fixture ───────────────────────────────────────────────────────────

/** A minimal single-step workflow agent that just logs via the db connector. */
function makeTrackerDef(id: string): AgentDefinition {
  return {
    id,
    name: `Tracker ${id}`,
    version: "1.0.0",
    actions: [
      {
        id: "log",
        connector: "db",
        params: { collection: "trace", operation: "insert_one", data: { label: "{{label}}" } },
      },
    ],
    intents: [
      {
        name: "trace",
        type: "workflow",
        input_schema: {
          type: "object",
          properties: { label: { type: "string", description: "Trace label" } },
          required: ["label"],
        },
        steps: [{ id: "step1", action: "log" }],
      },
    ],
  };
}

// ── Pattern A: defineAgent() + runAgent() ────────────────────────────────────

describe("Pattern A — defineAgent() fluent builder + runAgent()", () => {
  it("defineAgent() produces a valid AgentDefinition", () => {
    const def = defineAgent("test-a")
      .name("Test A")
      .version("2.0.0")
      .description("Built with the fluent builder")
      .action({ id: "act1", connector: "db", params: {} })
      .intent({
        name: "do_thing",
        type: "workflow",
        steps: [{ id: "s1", action: "act1" }],
      })
      .build();

    expect(def.id).toBe("test-a");
    expect(def.name).toBe("Test A");
    expect(def.version).toBe("2.0.0");
    expect(def.description).toBe("Built with the fluent builder");
    expect(def.actions).toHaveLength(1);
    expect(def.intents).toHaveLength(1);
    expect(def.intents![0].name).toBe("do_thing");
  });

  it("build() returns an immutable snapshot (mutating the builder does not affect prior builds)", () => {
    const builder = defineAgent("snap");
    const first = builder.build();
    builder.action({ id: "extra", connector: "db", params: {} });
    const second = builder.build();

    expect(first.actions).toHaveLength(0);
    expect(second.actions).toHaveLength(1);
  });

  it("runAgent() executes the intent and returns status=ready", async () => {
    const client = createTestClient();
    const def = makeTrackerDef("run-a-once");

    const result = await client.runAgent(def, "trace", { label: "hello" });

    expect(result.success).toBe(true);
    expect(result.status).toBe("ready");
  });

  it("runAgent() removes the agent from the registry after execution", async () => {
    const { AgentRegistry } = await import("@evolutese/agent-catalog");
    const client = createTestClient();
    const def = makeTrackerDef("run-a-cleanup");

    await client.runAgent(def, "trace", { label: "cleanup-test" });

    expect(AgentRegistry.hasAgent("run-a-cleanup")).toBe(false);
  });

  it("runAgent() can be called multiple times with the same definition", async () => {
    const client = createTestClient();
    const def = makeTrackerDef("run-a-multi");

    const [r1, r2] = await Promise.all([
      client.runAgent(makeTrackerDef("run-a-multi-1"), "trace", { label: "first" }),
      client.runAgent(makeTrackerDef("run-a-multi-2"), "trace", { label: "second" }),
    ]);

    expect(r1.status).toBe("ready");
    expect(r2.status).toBe("ready");
  });
});

// ── Pattern B: registerAgent() + execute() ───────────────────────────────────

describe("Pattern B — registerAgent() + execute()", () => {
  it("registerAgent() makes the agent available to execute()", async () => {
    const client = createTestClient();
    const def = makeTrackerDef("persistent-b");

    client.registerAgent(def);

    const result = await client.execute({
      tenant_id: "test",
      intent:    "persistent-b.trace",
      values:    { label: "persistent" },
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe("ready");
  });

  it("registered agent stays in registry after execute()", async () => {
    const { AgentRegistry } = await import("@evolutese/agent-catalog");
    const client = createTestClient();
    const def = makeTrackerDef("stays-b");

    client.registerAgent(def);
    await client.execute({ tenant_id: "test", intent: "stays-b.trace", values: { label: "x" } });

    expect(AgentRegistry.hasAgent("stays-b")).toBe(true);
  });

  it("can execute the same registered agent multiple times", async () => {
    const client = createTestClient();
    const def = makeTrackerDef("multi-b");

    client.registerAgent(def);

    const results = await Promise.all([
      client.execute({ tenant_id: "test", intent: "multi-b.trace", values: { label: "a" } }),
      client.execute({ tenant_id: "test", intent: "multi-b.trace", values: { label: "b" } }),
    ]);

    for (const r of results) {
      expect(r.status).toBe("ready");
    }
  });
});

// ── Pattern C: inline definition + runAgent() ────────────────────────────────

describe("Pattern C — inline AgentDefinition + runAgent()", () => {
  it("accepts a plain object without the builder", async () => {
    const client = createTestClient();
    const inline: AgentDefinition = makeTrackerDef("inline-c");

    const result = await client.runAgent(inline, "trace", { label: "inline" });

    expect(result.success).toBe(true);
    expect(result.status).toBe("ready");
  });

  it("cleans up the registry after an inline runAgent()", async () => {
    const { AgentRegistry } = await import("@evolutese/agent-catalog");
    const client = createTestClient();
    const inline: AgentDefinition = makeTrackerDef("inline-c-cleanup");

    await client.runAgent(inline, "trace", { label: "cleanup" });

    expect(AgentRegistry.hasAgent("inline-c-cleanup")).toBe(false);
  });
});

// ── Missing fields → incomplete status ───────────────────────────────────────

describe("incomplete intent handling", () => {
  it("runAgent() returns status=incomplete when required fields are missing", async () => {
    const client = createTestClient();
    const def = makeTrackerDef("incomplete-test");

    const result = await client.runAgent(def, "trace", {}); // label is required

    expect(result.success).toBe(true);
    expect(result.status).toBe("incomplete");
    expect(result.view?.missing).toBeDefined();
    expect((result.view?.missing as string[]).length).toBeGreaterThan(0);
  });
});
