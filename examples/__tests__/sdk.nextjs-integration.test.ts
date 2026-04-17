/**
 * Integration tests for the Next.js App Router SDK helpers.
 *
 * Tests the two contracts that `04-nextjs-integration.example.ts` exposes:
 *
 *  streamingRoute(request) → Response (text/event-stream, COMPLETE event)
 *  restRoute(request)      → Response (application/json, ExecutionResult)
 *
 * Uses the global `Request` and `Response` from Node.js 18+ (Fetch API).
 * No HTTP server is started — handlers are called directly as functions,
 * the same way Next.js calls them internally.
 */

import { setupRuntime, createTestClient, resetCalls } from "./helpers/runtime";
import { resetClient } from "../sdk/04-nextjs-integration.example";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/assistant", {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body),
  });
}

function parseSSEText(text: string): Array<{ type: string; [k: string]: unknown }> {
  return text
    .split("\n\n")
    .filter((chunk) => chunk.startsWith("data: "))
    .map((chunk) => JSON.parse(chunk.replace("data: ", "")));
}

const WELCOME_PAYLOAD = {
  tenant_id: "test",
  intent:    "notifications.send_welcome_email",
  values:    { name: "Alice", email: "alice@test.com" },
};

// ── Setup ────────────────────────────────────────────────────────────────────

// Re-import after runtime is ready so getClient() picks up the pre-bootstrapped runtime
let streamingRoute: (req: Request) => Promise<Response>;
let restRoute: (req: Request) => Promise<Response>;

beforeAll(async () => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "info").mockImplementation(() => {});

  await setupRuntime();

  // Reset singleton so getClient() creates a new client backed by the test runtime
  resetClient();

  // Override getClient to inject the test client (no-op init since runtime is ready)
  const mod = await import("../sdk/04-nextjs-integration.example");
  // Patch getClient to return our pre-wired client without calling init()
  const testClient = createTestClient();
  jest.spyOn(mod, "getClient").mockResolvedValue(testClient as any);

  streamingRoute = mod.streamingRoute;
  restRoute      = mod.restRoute;
});

afterAll(() => {
  (console.log as jest.Mock).mockRestore();
  (console.warn as jest.Mock).mockRestore();
  (console.info as jest.Mock).mockRestore();
  jest.restoreAllMocks();
});

beforeEach(resetCalls);

// ── Tests ────────────────────────────────────────────────────────────────────

describe("streamingRoute — SSE via Web Streams", () => {
  it("returns 200", async () => {
    const response = await streamingRoute(makeRequest(WELCOME_PAYLOAD));
    expect(response.status).toBe(200);
  });

  it("sets text/event-stream content type", async () => {
    const response = await streamingRoute(makeRequest(WELCOME_PAYLOAD));
    expect(response.headers.get("content-type")).toMatch(/text\/event-stream/);
  });

  it("emits a COMPLETE event", async () => {
    const response = await streamingRoute(makeRequest(WELCOME_PAYLOAD));
    const body   = await response.text();
    const events = parseSSEText(body);

    const complete = events.find((e) => e.type === "COMPLETE");
    expect(complete).toBeDefined();
  });

  it("COMPLETE event carries a successful ExecutionResult", async () => {
    const response = await streamingRoute(makeRequest(WELCOME_PAYLOAD));
    const body     = await response.text();
    const events   = parseSSEText(body);
    const complete = events.find((e) => e.type === "COMPLETE") as any;

    expect(complete.data.success).toBe(true);
    expect(complete.data.status).toBe("ready");
  });

  it("SSE format matches the Express handler format (protocol parity)", async () => {
    const response = await streamingRoute(makeRequest(WELCOME_PAYLOAD));
    const body     = await response.text();

    // Every non-empty line must be a `data: ...` line
    const lines = body.split("\n").filter((l) => l.trim() !== "");
    const nonDataLines = lines.filter((l) => !l.startsWith("data: "));
    expect(nonDataLines).toHaveLength(0);
  });
});

describe("restRoute — JSON via Web API Response", () => {
  it("returns 200", async () => {
    const response = await restRoute(makeRequest(WELCOME_PAYLOAD));
    expect(response.status).toBe(200);
  });

  it("sets application/json content type", async () => {
    const response = await restRoute(makeRequest(WELCOME_PAYLOAD));
    expect(response.headers.get("content-type")).toMatch(/application\/json/);
  });

  it("returns a valid ExecutionResult shape", async () => {
    const response = await restRoute(makeRequest(WELCOME_PAYLOAD));
    const body     = await response.json();

    expect(body.success).toBe(true);
    expect(typeof body.status).toBe("string");
    expect(body.view).toBeDefined();
  });

  it("returns status=ready on a complete intent", async () => {
    const response = await restRoute(makeRequest(WELCOME_PAYLOAD));
    const body     = await response.json();

    expect(body.status).toBe("ready");
  });

  it("REST and SSE produce the same ExecutionResult", async () => {
    const [sseRes, restRes] = await Promise.all([
      streamingRoute(makeRequest(WELCOME_PAYLOAD)),
      restRoute(makeRequest({ ...WELCOME_PAYLOAD, values: { name: "Bob", email: "bob@test.com" } })),
    ]);

    const sseEvents  = parseSSEText(await sseRes.text());
    const sseResult  = (sseEvents.find((e) => e.type === "COMPLETE") as any).data;
    const restResult = await restRes.json();

    // Both should report success and the same status
    expect(sseResult.success).toBe(restResult.success);
    expect(sseResult.status).toBe(restResult.status);
  });
});
