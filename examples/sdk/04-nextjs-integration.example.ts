/**
 * EXAMPLE 4: Next.js App Router Integration
 *
 * Shows how to wire EvoluteseClient into Next.js App Router route handlers —
 * the pattern used when adding Evolutese to an existing Next.js project.
 *
 * In a real Next.js project these would be separate files:
 *
 *   app/api/assistant/route.ts
 *   └── export const POST = createEvoluteseStreamRoute();
 *
 *   app/api/assistant-sync/route.ts
 *   └── export const POST = createEvoluteseRestRoute();
 *
 * Both handlers share the same singleton client so the runtime is only
 * bootstrapped once per server process (or per cold start in serverless).
 *
 * SSE protocol is identical to the Express variant so the same
 * @evolutese/react components work against both backends.
 *
 * Run (requires Next.js project context — this file shows the pattern):
 *   cd examples && npm run sdk:nextjs
 */

import { EvoluteseClient, createNextRoute, createNextRestRoute } from "@evolutese/sdk";

// ─────────────────────────────────────────────
// Singleton client — initialised once per process
// ─────────────────────────────────────────────

let _client: EvoluteseClient | null = null;

export async function getClient(overrides?: ConstructorParameters<typeof EvoluteseClient>[0]): Promise<EvoluteseClient> {
  if (!_client) {
    _client = new EvoluteseClient({
      provider: process.env.EVOLUTESE_PROVIDER ?? "openai",
      model:    process.env.EVOLUTESE_MODEL    ?? "gpt-4o",
      apiKey:   process.env.OPENAI_API_KEY,
      ...overrides,
    });
    await _client.init();
  }
  return _client;
}

/** Reset the singleton (useful in tests). */
export function resetClient(): void {
  _client = null;
}

// ─────────────────────────────────────────────
// Route handler factories
//
// In Next.js App Router, place these in your route files:
//   export const POST = streamingRoute;
//   export const POST = restRoute;
// ─────────────────────────────────────────────

export async function streamingRoute(request: Request): Promise<Response> {
  const client = await getClient();
  return createNextRoute(client)(request);
}

export async function restRoute(request: Request): Promise<Response> {
  const client = await getClient();
  return createNextRestRoute(client)(request);
}

// ─────────────────────────────────────────────
// Standalone demo (non-Next.js context)
// ─────────────────────────────────────────────

async function run() {
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set — skipping execution.");
    return;
  }

  const payload = JSON.stringify({
    tenant_id: "demo",
    intent:    "notifications.send_welcome_email",
    values:    { name: "Alice", email: "alice@example.com" },
  });

  console.log("\n── Streaming route ────────────────────────────────────");
  const streamResponse = await streamingRoute(
    new Request("http://localhost/api/assistant", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    payload,
    })
  );
  console.log("Status:", streamResponse.status);
  console.log("Content-Type:", streamResponse.headers.get("content-type"));
  const body = await streamResponse.text();
  console.log("Events (raw SSE):", body.slice(0, 200) + "...");

  console.log("\n── REST route ─────────────────────────────────────────");
  const restResponse = await restRoute(
    new Request("http://localhost/api/assistant-sync", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    payload,
    })
  );
  const result = await restResponse.json();
  console.log("Result:", JSON.stringify(result, null, 2));
}

if (require.main === module) {
  run().catch(console.error);
}

export { run };
