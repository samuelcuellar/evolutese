/**
 * Integration tests for the Express SDK helpers.
 *
 * Tests the three contracts that `03-express-integration.example.ts` exposes:
 *
 *  POST /api/assistant       — SSE stream ends with a COMPLETE event
 *  POST /api/assistant/sync  — REST returns { success, status, view }
 *  GET  /api/agents          — catalog lists the notifications agent
 *
 * All external connectors are stubbed (see helpers/runtime.ts).
 * The runtime execution path (YAML loading, step sequencing,
 * parameter resolution) is real.
 */

import request from "supertest";
import { setupRuntime, createTestClient, resetCalls } from "./helpers/runtime";
import { createApp } from "../sdk/03-express-integration.example";

// ── SSE helpers ───────────────────────────────────────────────────────────────

function parseSSEBody(body: string): Array<{ type: string; [k: string]: unknown }> {
  return body
    .split("\n\n")
    .filter((chunk) => chunk.startsWith("data: "))
    .map((chunk) => JSON.parse(chunk.replace("data: ", "")));
}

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
});

beforeEach(resetCalls);

// ── Tests ────────────────────────────────────────────────────────────────────

describe("POST /api/assistant — SSE streaming", () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    app = createApp(createTestClient());
  });

  it("responds with text/event-stream content type", async () => {
    const res = await request(app)
      .post("/api/assistant")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    { name: "Alice", email: "alice@test.com" },
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/event-stream/);
  });

  it("emits a COMPLETE event as the last event", async () => {
    const res = await request(app)
      .post("/api/assistant")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    { name: "Bob", email: "bob@test.com" },
      });

    const events = parseSSEBody(res.text);
    const completeEvent = events.find((e) => e.type === "COMPLETE");

    expect(completeEvent).toBeDefined();
  });

  it("COMPLETE event carries a successful ExecutionResult", async () => {
    const res = await request(app)
      .post("/api/assistant")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    { name: "Carol", email: "carol@test.com" },
      });

    const events  = parseSSEBody(res.text);
    const complete = events.find((e) => e.type === "COMPLETE") as any;

    expect(complete.data.success).toBe(true);
    expect(complete.data.status).toBe("ready");
    expect(complete.data.view).toBeDefined();
  });

  it("emits at least one trace event before COMPLETE", async () => {
    const res = await request(app)
      .post("/api/assistant")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    { name: "Dave", email: "dave@test.com" },
      });

    const events = parseSSEBody(res.text);
    const traceEvents = events.filter((e) => e.type !== "COMPLETE");

    expect(traceEvents.length).toBeGreaterThan(0);
  });
});

describe("POST /api/assistant/sync — REST", () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    app = createApp(createTestClient());
  });

  it("returns 200 with JSON content type", async () => {
    const res = await request(app)
      .post("/api/assistant/sync")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    { name: "Eve", email: "eve@test.com" },
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
  });

  it("returns a valid ExecutionResult shape", async () => {
    const res = await request(app)
      .post("/api/assistant/sync")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    { name: "Frank", email: "frank@test.com" },
      });

    expect(res.body.success).toBe(true);
    expect(typeof res.body.status).toBe("string");
    expect(res.body.view).toBeDefined();
  });

  it("returns status=ready on a complete intent", async () => {
    const res = await request(app)
      .post("/api/assistant/sync")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    { name: "Grace", email: "grace@test.com" },
      });

    expect(res.body.status).toBe("ready");
  });

  it("returns status=incomplete when required fields are missing", async () => {
    const res = await request(app)
      .post("/api/assistant/sync")
      .send({
        tenant_id: "test",
        intent:    "notifications.send_welcome_email",
        values:    {}, // name and email missing
      });

    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("incomplete");
    expect(res.body.view?.missing?.length).toBeGreaterThan(0);
  });
});

describe("GET /api/agents — catalog", () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    app = createApp(createTestClient());
  });

  it("returns 200 with an agents array", async () => {
    const res = await request(app).get("/api/agents");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.agents)).toBe(true);
  });

  it("includes the notifications agent", async () => {
    const res = await request(app).get("/api/agents");
    const notifications = res.body.agents.find((a: any) => a.id === "notifications");

    expect(notifications).toBeDefined();
    expect(notifications.name).toBeDefined();
  });

  it("exposes agent intents in the catalog", async () => {
    const res = await request(app).get("/api/agents");
    const notifications = res.body.agents.find((a: any) => a.id === "notifications");

    expect(Array.isArray(notifications.intents)).toBe(true);
    const intentNames = notifications.intents.map((i: any) => i.name ?? i);
    expect(intentNames).toContain("send_welcome_email");
  });
});
