import { AgenticOrchestrator } from "../AgenticOrchestrator";
import { InMemoryMemoryStore } from "../MemoryStore";
import { InMemoryThreadManager } from "../ThreadManager";
import { ExecutionEngine } from "../ExecutionEngine";
import { AgentResolver } from "../../utils/AgentResolver";
import { IStateManager } from "../StateManager";

jest.mock("uuid", () => ({ v4: () => "mocked-uuid-123" }));

const mockExecutionEngine = {
  executeAction: jest.fn().mockResolvedValue({ invoiceId: "INV-001", total: 500 }),
} as unknown as ExecutionEngine;

const mockStateManager = {
  createExecutionContext: jest.fn().mockResolvedValue("exec_123"),
  updateState: jest.fn(),
  getState: jest.fn(),
} as unknown as IStateManager;

const mockAgentResolver = {
  listAgentIds: () => ["invoice"],
  getAgentConfig: async () => ({
    name: "Invoice",
    description: "Manages invoices",
    preferredView: "form",
    intents: new Map([
      ["draft_invoice", { name: "draft_invoice", description: "Draft an invoice", preferredView: "document", outputSchema: null }],
    ]),
  }),
  getAgent: (_id: string) => ({
    definition: {
      intents: [{ name: "draft_invoice", description: "Draft an invoice", input_schema: { type: "object", properties: {}, required: [] } }],
      actions: [],
    },
  }),
} as unknown as AgentResolver;

function makeOrchestrator() {
  const memoryStore = new InMemoryMemoryStore();
  const threadManager = new InMemoryThreadManager(memoryStore);
  const orchestrator = new AgenticOrchestrator(threadManager, mockExecutionEngine, mockStateManager, mockAgentResolver);
  return { orchestrator, threadManager };
}

describe("AgenticOrchestrator — happy path", () => {
  beforeEach(() => jest.clearAllMocks());

  it("executes tool call and returns presenter result", async () => {
    const { orchestrator } = makeOrchestrator();

    (orchestrator as any).callLLM = jest.fn()
      .mockResolvedValueOnce({
        content: null,
        tool_calls: [{ id: "c1", type: "function", function: { name: "invoice__intent__draft_invoice", arguments: '{"customer_name":"John"}' } }],
      })
      .mockResolvedValueOnce({
        content: "Invoice drafted for John.",
        tool_calls: [],
      });

    const result = await orchestrator.handleInteraction(
      { threadId: "t1", tenantId: "tenant_1", text: "draft invoice for John" },
      { apiKey: "test" }
    );

    expect(mockExecutionEngine.executeAction).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("ready");
  });

  it("appends user and assistant messages to thread", async () => {
    const { orchestrator, threadManager } = makeOrchestrator();

    (orchestrator as any).callLLM = jest.fn().mockResolvedValue({
      content: "I need more info.",
      tool_calls: [],
    });

    await orchestrator.handleInteraction(
      { threadId: "t2", tenantId: "tenant_1", text: "hello" },
      { apiKey: "test" }
    );

    const messages = await threadManager.getThreadContext("t2");
    expect(messages.some(m => m.role === "user" && m.content === "hello")).toBe(true);
    expect(messages.some(m => m.role === "assistant")).toBe(true);
  });
});

describe("AgenticOrchestrator — HITL", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns waiting_for_input when LLM calls ask_user tool", async () => {
    const { orchestrator } = makeOrchestrator();

    (orchestrator as any).callLLM = jest.fn().mockResolvedValueOnce({
      content: null,
      tool_calls: [{
        id: "c2",
        type: "function",
        function: { name: "ask_user", arguments: '{"question":"What is the customer name?"}' },
      }],
    });

    const result = await orchestrator.handleInteraction(
      { threadId: "t3", tenantId: "tenant_1", text: "create invoice" },
      { apiKey: "test" }
    );

    expect(result.status).toBe("waiting_for_input");
    expect(result.question).toBe("What is the customer name?");
    expect(result.threadId).toBe("t3");
    expect(mockExecutionEngine.executeAction).not.toHaveBeenCalled();
  });

  it("returns waiting_for_input when LLM responds with text and no prior execution", async () => {
    const { orchestrator } = makeOrchestrator();

    (orchestrator as any).callLLM = jest.fn().mockResolvedValueOnce({
      content: "Could you clarify what you need?",
      tool_calls: [],
    });

    const result = await orchestrator.handleInteraction(
      { threadId: "t4", tenantId: "tenant_1", text: "do something" },
      { apiKey: "test" }
    );

    expect(result.status).toBe("waiting_for_input");
    expect(result.question).toBe("Could you clarify what you need?");
    expect(result.threadId).toBe("t4");
  });

  it("resumes thread context on second message", async () => {
    const { orchestrator, threadManager } = makeOrchestrator();

    // First turn: ask_user
    (orchestrator as any).callLLM = jest.fn().mockResolvedValueOnce({
      content: null,
      tool_calls: [{ id: "c3", type: "function", function: { name: "ask_user", arguments: '{"question":"Name?"}' } }],
    });

    await orchestrator.handleInteraction(
      { threadId: "t5", tenantId: "tenant_1", text: "create invoice" },
      { apiKey: "test" }
    );

    // Second turn: user provides answer
    (orchestrator as any).callLLM = jest.fn()
      .mockResolvedValueOnce({
        content: null,
        tool_calls: [{ id: "c4", type: "function", function: { name: "invoice__intent__draft_invoice", arguments: '{"customer_name":"John"}' } }],
      })
      .mockResolvedValueOnce({ content: "Done!", tool_calls: [] });

    const result = await orchestrator.handleInteraction(
      { threadId: "t5", tenantId: "tenant_1", text: "John" },
      { apiKey: "test" }
    );

    // Thread should have both turns
    const messages = await threadManager.getThreadContext("t5");
    const userMessages = messages.filter(m => m.role === "user");
    expect(userMessages).toHaveLength(2);

    expect(result.status).toBe("ready");
    expect(mockExecutionEngine.executeAction).toHaveBeenCalledTimes(1);
  });
});

describe("AgenticOrchestrator — max iterations", () => {
  it("throws after exceeding max iterations", async () => {
    const { orchestrator } = makeOrchestrator();

    // Always return a tool call that fails — forces loop to exhaust
    (orchestrator as any).callLLM = jest.fn().mockResolvedValue({
      content: null,
      tool_calls: [{ id: "c5", type: "function", function: { name: "invoice__action__unknown", arguments: '{}' } }],
    });

    await expect(
      orchestrator.handleInteraction(
        { threadId: "t6", tenantId: "tenant_1", text: "loop forever" },
        { apiKey: "test" }
      )
    ).rejects.toThrow("maximum iterations");
  });
});
