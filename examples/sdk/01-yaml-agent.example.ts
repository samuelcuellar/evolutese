/**
 * EXAMPLE 1: YAML Agent via SDK
 *
 * Shows the standard way to run Evolutese agents:
 *
 *  1. Agent behavior is declared in agents/notifications/agent.yml.
 *     No TypeScript code needed for the agent logic itself.
 *
 *  2. EvoluteseClient loads all agent YAML files from the agents/ directory,
 *     wires the runtime, and exposes execute() / stream().
 *
 *  3. Intents are addressed as "<agentId>.<intentName>".
 *
 * Run from the examples/ directory so the client resolves agents/ correctly:
 *
 *   cd examples
 *   npm run sdk:yaml    # or: npx tsx sdk/01-yaml-agent.example.ts
 *
 * Required env vars:
 *   OPENAI_API_KEY   — for the llm connector (compose_body action)
 *   SMTP_HOST        — for the mail connector (omit to run in simulation mode)
 */

import { EvoluteseClient } from "@evolutese/sdk";

const client = new EvoluteseClient({
  // Optional: set the LLM provider and model globally
  provider: "openai",
  model:    "gpt-4o-mini",
  apiKey:   process.env.OPENAI_API_KEY,
});

// ─────────────────────────────────────────────
// Intent 1: send_welcome_email
// ─────────────────────────────────────────────

async function runWelcomeEmail() {
  console.log("\n── notifications.send_welcome_email ───────────────────");

  const result = await client.execute({
    tenant_id: "demo",
    intent: "notifications.send_welcome_email",
    values: {
      name:  "Alice",
      email: "alice@example.com",
    },
  });

  console.log("Status:", result.status);
  console.log("View:  ", result.view);
}

// ─────────────────────────────────────────────
// Intent 2: send_digest (with streaming events)
// ─────────────────────────────────────────────

async function runDigestWithStreaming() {
  console.log("\n── notifications.send_digest (streaming) ──────────────");

  const result = await client.stream(
    {
      tenant_id: "demo",
      intent: "notifications.send_digest",
      values: {
        team_email: "engineering@example.com",
        team_name:  "Engineering",
      },
    },
    (event) => {
      // Each step emits trace events as it executes
      console.log(`  [event] ${event.type}${(event as any).nodeId ? ` → ${(event as any).nodeId}` : ""}`);
    }
  );

  console.log("Status:", result.status);
  console.log("View:  ", result.view);
}

// ─────────────────────────────────────────────
// Run
// ─────────────────────────────────────────────

async function run() {
  await client.init();

  await runWelcomeEmail();
  await runDigestWithStreaming();
}

if (require.main === module) {
  run().catch(console.error);
}

export { run };
