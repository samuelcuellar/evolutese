/**
 * EXAMPLE 2: Custom Connector via Programmatic SDK
 *
 * Shows how to override or extend the built-in connectors at bootstrap time.
 * The same YAML agents are used — the connector name in the YAML ("mail")
 * is what links the agent action to the implementation you register here.
 *
 * Two patterns are shown:
 *
 *  A. Replace "mail" with a custom connector
 *     Useful when you want full control: log to a file, call a third-party
 *     API, write to a queue, etc.  The YAML agent doesn't change at all.
 *
 *  B. BYOK — pass LLM credentials per-request
 *     Useful for multi-tenant apps where each tenant has their own API key.
 *     The key is passed in execute() and the runtime resolves it at runtime.
 *
 * Run from the examples/ directory:
 *
 *   cd examples
 *   npm run sdk:custom   # or: npx tsx sdk/02-custom-connector.example.ts
 */

import fs from "fs";
import path from "path";
import { EvoluteseClient } from "@evolutese/sdk";
import type { Connector, ConnectorExecutionContext } from "@evolutese/runtime";

// ─────────────────────────────────────────────
// Pattern A: Custom mail connector
//
// Implements the same interface as MailConnector.
// This one writes emails to a local .jsonl log instead of sending them.
// ─────────────────────────────────────────────

interface MailParams {
  to: string | string[];
  subject: string;
  body: string;
  from?: string;
}

class FileMailConnector implements Connector<MailParams> {
  private logPath: string;

  constructor(logPath = "mail.log.jsonl") {
    this.logPath = path.resolve(logPath);
  }

  async execute(params: MailParams, context?: ConnectorExecutionContext): Promise<Record<string, unknown>> {
    const entry = {
      timestamp: new Date().toISOString(),
      to:        params.to,
      subject:   params.subject,
      body:      params.body,
      from:      params.from ?? "noreply@evolutese.local",
      agent:     context?.agent,
      action:    context?.action,
    };

    fs.appendFileSync(this.logPath, JSON.stringify(entry) + "\n");
    console.log(`  [FileMailConnector] Logged email to ${this.logPath}`);

    return { status: "logged", to: params.to, subject: params.subject };
  }

  async test(): Promise<{ success: boolean; message: string }> {
    try {
      fs.accessSync(path.dirname(this.logPath), fs.constants.W_OK);
      return { success: true, message: `Log path is writable: ${this.logPath}` };
    } catch {
      return { success: false, message: `Cannot write to ${this.logPath}` };
    }
  }
}

// ─────────────────────────────────────────────
// Pattern A: EvoluteseClient with custom connector
// ─────────────────────────────────────────────

async function runWithCustomConnector() {
  console.log("\n── Pattern A: Custom mail connector ───────────────────");

  const client = new EvoluteseClient({
    apiKey:   process.env.OPENAI_API_KEY,
    provider: "openai",
    model:    "gpt-4o-mini",
    // Swap "mail" with our file-based implementation.
    // The YAML agent uses connector: mail — this is resolved by name at runtime.
    connectors: {
      mail: new FileMailConnector("./sent-emails.log.jsonl"),
    },
  });

  await client.init();

  const result = await client.execute({
    tenant_id: "demo",
    intent:    "notifications.send_welcome_email",
    values: { name: "Bob", email: "bob@example.com" },
  });

  console.log("Status:", result.status);
  console.log("View:  ", result.view);
  console.log("Check sent-emails.log.jsonl for the logged email.");
}

// ─────────────────────────────────────────────
// Pattern B: BYOK — per-request LLM credentials
//
// The tenant's API key is passed at execute() time via a plugin or
// directly via the client's apiKey option.  Each request resolves
// its own provider without affecting other concurrent requests.
// ─────────────────────────────────────────────

async function runWithBYOK() {
  console.log("\n── Pattern B: BYOK (per-tenant LLM key) ───────────────");

  // Tenant A uses their own OpenAI key
  const clientTenantA = new EvoluteseClient({
    apiKey:   process.env.TENANT_A_OPENAI_KEY ?? process.env.OPENAI_API_KEY,
    provider: "openai",
    model:    "gpt-4o-mini",
  });

  // Tenant B could use a different provider/model entirely
  const clientTenantB = new EvoluteseClient({
    apiKey:   process.env.TENANT_B_OPENAI_KEY ?? process.env.OPENAI_API_KEY,
    provider: "openai",
    model:    "gpt-3.5-turbo",
  });

  await Promise.all([clientTenantA.init(), clientTenantB.init()]);

  const [resultA, resultB] = await Promise.all([
    clientTenantA.execute({
      tenant_id: "tenant-a",
      intent:    "notifications.send_welcome_email",
      values:    { name: "Carol", email: "carol@tenant-a.com" },
    }),
    clientTenantB.execute({
      tenant_id: "tenant-b",
      intent:    "notifications.send_welcome_email",
      values:    { name: "Dave", email: "dave@tenant-b.com" },
    }),
  ]);

  console.log("Tenant A result:", resultA.status);
  console.log("Tenant B result:", resultB.status);
}

// ─────────────────────────────────────────────
// Run
// ─────────────────────────────────────────────

async function run() {
  await runWithCustomConnector();

  if (process.env.OPENAI_API_KEY) {
    await runWithBYOK();
  } else {
    console.log("\nSkipping Pattern B — OPENAI_API_KEY not set.");
  }
}

if (require.main === module) {
  run().catch(console.error);
}

export { run };
