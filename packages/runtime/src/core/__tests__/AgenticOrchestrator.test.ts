import { AgenticOrchestrator } from "../AgenticOrchestrator";
import { InMemoryMemoryStore } from "../MemoryStore";
import { InMemoryThreadManager } from "../ThreadManager";
import { ExecutionEngine } from "../ExecutionEngine";
import { AgentResolver } from "../../utils/AgentResolver";
import { IStateManager } from "../StateManager";

jest.mock("uuid", () => ({ v4: () => "mocked-uuid-123" }));

// Create mocks
const mockExecutionEngine = {
    executeAction: jest.fn()
} as unknown as ExecutionEngine;

const mockStateManager = {
    createExecutionContext: jest.fn().mockResolvedValue("exec_123"),
    updateState: jest.fn(),
    getState: jest.fn()
} as unknown as IStateManager;

const mockAgentResolver = {
    listAgentIds: () => ["invoice"],
    getAgentConfig: () => ({ intents: new Map() }),
    getAgent: (_id: string) => ({
        definition: {
            actions: [
                {
                    id: "get_invoice_details",
                    connector: "mongo",
                    required_context: ["invoice_number_to_fetch"]
                }
            ]
        }
    })
} as unknown as AgentResolver;

describe("AgenticOrchestrator", () => {
    let memoryStore: InMemoryMemoryStore;
    let threadManager: InMemoryThreadManager;
    let orchestrator: AgenticOrchestrator;

    beforeEach(() => {
        jest.clearAllMocks();
        memoryStore = new InMemoryMemoryStore();
        threadManager = new InMemoryThreadManager(memoryStore);
        orchestrator = new AgenticOrchestrator(threadManager, mockExecutionEngine, mockStateManager, mockAgentResolver);

        // Mock the LLM call to return a tool call that misses the required context
        // We override callLLM for testing purposes via any cast
        (orchestrator as any).callLLM = jest.fn()
            .mockResolvedValueOnce({
                content: null,
                tool_calls: [
                    {
                        id: "call_abc",
                        type: "function",
                        function: {
                            name: "invoice__action__get_invoice_details",
                            arguments: "{}" // Missing required invoice_number_to_fetch
                        }
                    }
                ]
            })
            .mockResolvedValueOnce({
                content: "I need to know the invoice number first.",
                tool_calls: []
            });
    });

    it("should reject tool calls that lack required_context locally without executing", async () => {
        const result = await orchestrator.handleInteraction(
            { threadId: "thread_1", tenantId: "tenant_1", text: "get details" },
            { apiKey: "test" }
        );

        // Execution engine shouldn't be called because required context was missing
        expect(mockExecutionEngine.executeAction).not.toHaveBeenCalled();

        // LLM asked for missing context — orchestrator signals waiting_for_input
        expect(result.status).toBe("waiting_for_input");
        expect(result.question).toBe("I need to know the invoice number first.");

        // Check thread history to see the rejection message
        const context = await threadManager.getThreadContext("thread_1");
        const rejectionMsg = context.find(c => c.role === "tool" && c.content?.includes("reject"));

        expect(rejectionMsg).toBeDefined();
        expect(rejectionMsg?.content).toContain("Action rejected");
        expect(rejectionMsg?.content).toContain("Missing required_context: 'invoice_number_to_fetch'");
    });
});
