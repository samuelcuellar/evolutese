/**
 * EXAMPLE 5: Programmatic Agent Definition
 *
 * Shows how to define agents entirely in TypeScript — no YAML files needed.
 * Three patterns, from simplest to most flexible:
 *
 *  Pattern A — defineAgent() fluent builder
 *    Chain calls to build an AgentDefinition, then run it with runAgent().
 *    Best for one-off or generated agents.
 *
 *  Pattern B — registerAgent() persistent registration
 *    Register an agent once so it can be invoked by id through the normal
 *    execute() / stream() API across multiple requests.
 *    Best when the agent lives for the lifetime of the process.
 *
 *  Pattern C — inline AgentDefinition object with runAgent()
 *    Pass a plain object directly. runAgent() registers it, executes the
 *    intent, then removes it — no registry pollution.
 *    Best for truly ephemeral, per-request agents.
 *
 * Run:
 *   cd examples && npm run sdk:programmatic
 */

import { EvoluteseClient, defineAgent, type AgentDefinition } from "@evolutese/sdk";
import { DatabaseConnector, InMemoryDataConnector, type Connector } from "@evolutese/runtime";

// ── Stub connectors (replace with real ones in production) ───────────────────

const mockMail: Connector = {
  async execute(params) {
    console.log("[mail]", JSON.stringify(params, null, 2));
    return { status: "sent", to: (params as any).to };
  },
};

const mockLlm: Connector = {
  async execute(params) {
    const name = (params as any).variables?.name ?? "friend";
    return { body: `Hi ${name}, welcome aboard!` };
  },
};

// ── Pattern A — defineAgent() fluent builder ─────────────────────────────────

const greeterDef = defineAgent("greeter")
  .name("Greeter")
  .version("1.0.0")
  .description("Sends a personalised greeting email")
  .action({ id: "compose",      connector: "llm",  params: { objective: "Write a short welcome message for {{name}}." } })
  .action({ id: "send_email",   connector: "mail", params: { to: "{{email}}", subject: "Welcome!", body: "{{compose.body}}" } })
  .intent({
    name: "greet",
    type: "workflow",
    description: "Send a welcome email",
    input_schema: {
      type: "object",
      properties: {
        name:  { type: "string", description: "Recipient name" },
        email: { type: "string", description: "Recipient email" },
      },
      required: ["name", "email"],
    },
    steps: [
      { id: "compose",    action: "compose",    params: { variables: { name: "{{name}}" } } },
      { id: "send_email", action: "send_email",  params: { to: "{{email}}", body: "{{compose.body}}" } },
    ],
  })
  .build();

// ── Pattern B — persistent registerAgent() ───────────────────────────────────

const analyticsAgentDef: AgentDefinition = {
  id:      "analytics",
  name:    "Analytics",
  version: "1.0.0",
  description: "Logs events to an in-memory store",
  actions: [
    { id: "log_event", connector: "db", params: { collection: "events", operation: "insert_one", data: { type: "{{event_type}}", ts: "{{timestamp}}" } } },
  ],
  intents: [
    {
      name: "track",
      type: "workflow",
      description: "Track an analytics event",
      input_schema: {
        type: "object",
        properties: {
          event_type: { type: "string" },
          timestamp:  { type: "string" },
        },
        required: ["event_type"],
      },
      steps: [
        { id: "log", action: "log_event" },
      ],
    },
  ],
};

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const client = new EvoluteseClient({
    connectors: {
      mail: mockMail,
      llm:  mockLlm,
      db:   new DatabaseConnector({ memory: new InMemoryDataConnector() }),
    },
  });
  await client.init();

  // Pattern A: run a one-shot greeting — registered then removed automatically
  console.log("\n── Pattern A: defineAgent() + runAgent() ──");
  const resultA = await client.runAgent(greeterDef, "greet", {
    name:  "Alice",
    email: "alice@example.com",
  });
  console.log("status:", resultA.status);

  // Pattern B: register analytics agent persistently, then call it twice
  console.log("\n── Pattern B: registerAgent() + execute() ──");
  client.registerAgent(analyticsAgentDef);

  const [r1, r2] = await Promise.all([
    client.execute({ tenant_id: "demo", intent: "analytics.track", values: { event_type: "page_view",  timestamp: new Date().toISOString() } }),
    client.execute({ tenant_id: "demo", intent: "analytics.track", values: { event_type: "button_click", timestamp: new Date().toISOString() } }),
  ]);
  console.log("track #1 status:", r1.status);
  console.log("track #2 status:", r2.status);

  // Pattern C: inline definition object, runAgent() — same as A but without the builder
  console.log("\n── Pattern C: inline definition + runAgent() ──");
  const inlineDef: AgentDefinition = {
    id:      "pinger",
    name:    "Pinger",
    version: "1.0.0",
    actions: [{ id: "ping", connector: "db", params: { collection: "pings", operation: "insert_one", data: { ts: "{{ts}}" } } }],
    intents: [
      {
        name: "ping",
        type: "workflow",
        steps: [{ id: "do_ping", action: "ping" }],
        input_schema: { type: "object", properties: { ts: { type: "string" } } },
      },
    ],
  };

  const resultC = await client.runAgent(inlineDef, "ping", { ts: new Date().toISOString() });
  console.log("ping status:", resultC.status);
}

if (require.main === module) {
  main().catch(console.error);
}

export { greeterDef, analyticsAgentDef, main };
