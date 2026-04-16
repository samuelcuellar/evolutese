import { RuntimePresenter } from "../RuntimePresenter";
import { setAgentResolver, AgentResolver } from "../../utils/AgentResolver";

const makeResolver = (overrides: Partial<AgentResolver> = {}): AgentResolver => ({
  getAgent: () => null,
  match: async () => null,
  getAgentConfig: async (agentId) => {
    if (agentId === "invoice") {
      return {
        name: "Invoice",
        preferredView: "form",
        intents: new Map([
          ["draft_invoice", { name: "draft_invoice", preferredView: "document" }],
          ["list_invoices", { name: "list_invoices", preferred_view: "table" } as any],
        ]),
      };
    }
    return null;
  },
  listAgentIds: () => [],
  ...overrides,
});

describe("RuntimePresenter", () => {
  let presenter: RuntimePresenter;

  beforeEach(() => {
    const resolver = makeResolver();
    setAgentResolver(resolver);
    presenter = new RuntimePresenter({ agentResolver: resolver });
  });

  describe("presentExecutionResult — view inference", () => {
    it("uses intent-level preferred_view when set", async () => {
      const result = await presenter.presentExecutionResult(
        "exec_1",
        { type: "invoice.draft_invoice", params: {} },
        { title: "Invoice #1", customer_name: "John" },
        null
      );
      expect(result.status).toBe("ready");
      expect(result.view.preferredView).toBe("document");
    });

    it("infers table when result is array and intent has no explicit view", async () => {
      // fetch_invoices is an action, not in intents map → no intentConfig
      const result = await presenter.presentExecutionResult(
        "exec_2",
        { type: "invoice.fetch_invoices", params: {} },
        [{ id: "INV-001" }, { id: "INV-002" }],
        null
      );
      expect(result.view.preferredView).toBe("table");
      expect(result.view.rows).toHaveLength(2);
    });

    it("agent-level default does NOT block array→table inference", async () => {
      // invoice agent has preferredView: "form" as default
      // but fetch_invoices returns array with no intent-level view → must be table
      const result = await presenter.presentExecutionResult(
        "exec_3",
        { type: "invoice.fetch_invoices", params: {} },
        [{ id: "INV-001" }],
        null
      );
      expect(result.view.preferredView).toBe("table");
    });

    it("respects intent preferred_view even when result is array", async () => {
      // list_invoices has preferred_view: "table" explicitly — still table, but via intent not inference
      const result = await presenter.presentExecutionResult(
        "exec_4",
        { type: "invoice.list_invoices", params: {} },
        [{ id: "INV-001" }],
        null
      );
      expect(result.view.preferredView).toBe("table");
    });

    it("falls back to agent default for non-array result with no intent view", async () => {
      const result = await presenter.presentExecutionResult(
        "exec_5",
        { type: "invoice.fetch_invoices", params: {} },
        { single: "object" },
        null
      );
      // Not an array → no inference → falls back to agent default "form"
      expect(result.view.preferredView).toBe("form");
    });

    it("returns ready status and preserves message", async () => {
      const result = await presenter.presentExecutionResult(
        "exec_6",
        { type: "invoice.draft_invoice", params: {} },
        { total: 100, message: "Invoice drafted" },
        null
      );
      expect(result.status).toBe("ready");
      expect(result.view.message).toBe("Invoice drafted");
    });
  });

  describe("presentIncomplete", () => {
    it("returns incomplete status with missing fields", async () => {
      const result = await presenter.presentIncomplete(
        "exec_7",
        { type: "invoice.draft_invoice", params: { customer_name: "John" } },
        ["total", "items"],
        null
      );
      expect(result.status).toBe("incomplete");
      expect(result.view.missing).toEqual(["total", "items"]);
      expect(result.view.preferredView).toBe("document");
    });
  });

  describe("presentError", () => {
    it("returns ready status with error message", () => {
      const result = presenter.presentError("invoice.draft_invoice", new Error("LLM timeout"), "exec_8");
      expect(result.status).toBe("ready");
      expect(result.view.message).toBe("LLM timeout");
    });
  });

  describe("lazy agentResolver", () => {
    it("resolves agentResolver on first use, not at construction", () => {
      // Should not throw even if global resolver isn't set yet
      // because resolver is passed via options
      const localResolver = makeResolver();
      expect(() => new RuntimePresenter({ agentResolver: localResolver })).not.toThrow();
    });
  });
});
