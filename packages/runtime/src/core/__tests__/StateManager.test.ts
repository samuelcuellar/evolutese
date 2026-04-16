import { InMemoryStateManager } from "../StateManager";

jest.mock("uuid", () => {
  let counter = 0;
  return { v4: () => `uuid-${++counter}` };
});

describe("InMemoryStateManager", () => {
  let sm: InMemoryStateManager;

  beforeEach(() => {
    sm = new InMemoryStateManager();
  });

  it("creates execution context and returns an id", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", { customer: "John" });
    expect(typeof id).toBe("string");
    expect(id.length).toBeGreaterThan(0);
  });

  it("getState returns the created context", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", { customer: "John" });
    const ctx = await sm.getState(id);
    expect(ctx).not.toBeNull();
    expect(ctx!.agentId).toBe("invoice");
    expect(ctx!.intentId).toBe("draft_invoice");
    expect(ctx!.state).toBe("PENDING");
    expect(ctx!.payload).toEqual({ customer: "John" });
  });

  it("updateState transitions correctly", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", {});
    await sm.updateState(id, "EXECUTING", { payload: { enriched: true } });
    const ctx = await sm.getState(id);
    expect(ctx!.state).toBe("EXECUTING");
    expect(ctx!.payload).toEqual({ enriched: true });
  });

  it("full lifecycle: PENDING → READY → DONE", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", { customer: "John" });
    await sm.updateState(id, "READY", { payload: { customer: "John", total: 100 } });
    await sm.updateState(id, "DONE", { result: { invoiceId: "INV-001" } });

    const ctx = await sm.getState(id);
    expect(ctx!.state).toBe("DONE");
    expect(ctx!.result).toEqual({ invoiceId: "INV-001" });
  });

  it("appendAuditEntry adds to audit log", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", {});
    await sm.appendAuditEntry(id, { timestamp: new Date().toISOString(), type: "INFO", message: "Started" });
    await sm.appendAuditEntry(id, { timestamp: new Date().toISOString(), type: "INFO", message: "Completed" });

    const log = await sm.getAuditLog(id);
    expect(log).toHaveLength(2);
    expect(log[0].message).toBe("Started");
    expect(log[1].message).toBe("Completed");
  });

  it("getExecutionsByAgent filters correctly", async () => {
    await sm.createExecutionContext("invoice", "draft_invoice", {});
    await sm.createExecutionContext("invoice", "list_invoices", {});
    await sm.createExecutionContext("reconciliation", "reconcile", {});

    const invoiceExecs = await sm.getExecutionsByAgent("invoice");
    expect(invoiceExecs).toHaveLength(2);
    expect(invoiceExecs.every(e => e.agentId === "invoice")).toBe(true);
  });

  it("getExecutionsByState filters correctly", async () => {
    const id1 = await sm.createExecutionContext("invoice", "draft_invoice", {});
    const id2 = await sm.createExecutionContext("invoice", "list_invoices", {});
    await sm.updateState(id1, "DONE");

    const done = await sm.getExecutionsByState("DONE");
    const pending = await sm.getExecutionsByState("PENDING");
    expect(done.some(e => e.executionId === id1)).toBe(true);
    expect(pending.some(e => e.executionId === id2)).toBe(true);
  });

  it("cleanup removes old DONE/ERROR executions", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", {});
    await sm.updateState(id, "DONE");

    // cleanup with 0ms threshold removes everything done
    const cleaned = await sm.cleanup(0);
    expect(cleaned).toBeGreaterThanOrEqual(1);
    expect(await sm.getState(id)).toBeNull();
  });

  it("WAITING_FOR_INPUT is a valid state", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", {});
    await sm.updateState(id, "WAITING_FOR_INPUT");
    const ctx = await sm.getState(id);
    expect(ctx!.state).toBe("WAITING_FOR_INPUT");
  });

  it("returns copy from getState — mutations do not affect stored state", async () => {
    const id = await sm.createExecutionContext("invoice", "draft_invoice", { customer: "John" });
    const ctx = await sm.getState(id);
    ctx!.payload.customer = "MUTATED";
    const ctx2 = await sm.getState(id);
    expect(ctx2!.payload.customer).toBe("John");
  });
});
