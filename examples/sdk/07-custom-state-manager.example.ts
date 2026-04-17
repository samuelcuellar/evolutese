import { EvoluteseClient } from "@evolutese/sdk";
import { 
  IStateManager, 
  ExecutionContext, 
  ExecutionState, 
  AuditEntry, 
  ExecutionSummary, 
  RuntimePlugin,
  RuntimeContext
} from "@evolutese/runtime";

/**
 * 1. Implement the Open Core Interface
 * @evolutese/runtime provides the `IStateManager` interface without enforcing logic.
 */
class RedisStateManager implements IStateManager {
  private redisClient: any; // Mock: In a real app this is your `import { createClient } from "redis"`

  constructor(redisUrl: string) {
    // This is where you would initialize the external Redis client
    console.log(`[RedisStateManager] Connecting to ${redisUrl}...`);
    this.redisClient = {}; 
  }

  async createExecutionContext(agentId: string, intentId: string, payload: Record<string, unknown>): Promise<string> {
    const executionId = `exec_${Date.now()}`;
    // await this.redisClient.hSet(...)
    console.log(`[RedisStateManager] Saved new execution ${executionId} to Redis for intent ${intentId}`);
    return executionId;
  }

  async updateState(executionId: string, newState: ExecutionState, data?: Partial<ExecutionContext>): Promise<void> {
    // await this.redisClient.hSet(...)
    console.log(`[RedisStateManager] Updated execution ${executionId} to state ${newState}`);
  }

  async getState(executionId: string): Promise<ExecutionContext | null> {
    return null; // Mock read from redis
  }

  async appendAuditEntry(executionId: string, logEntry: AuditEntry): Promise<void> {
    // await this.redisClient.lPush(...)
  }

  async getExecutionsByAgent(agentId: string): Promise<ExecutionContext[]> { return []; }
  async getExecutionsByState(state: ExecutionState): Promise<ExecutionContext[]> { return []; }
  async getAuditLog(executionId: string): Promise<AuditEntry[]> { return []; }
  async listExecutions(): Promise<ExecutionSummary[]> { return []; }
  async getAllExecutions(): Promise<ExecutionContext[]> { return []; }
  async cleanup(olderThanMs: number): Promise<number> { return 0; }
}

/**
 * 2. Combine your implementation into a Runtime Plugin
 * The Plugin system allows injecting "Pro" or "Headless" infrastructure over the "Core" Engine
 */
const redisPersistencePlugin: RuntimePlugin = {
  name: "redis-persistence",
  install: (ctx: RuntimeContext) => {
    // Overriding the default `InMemoryStateManager` with our Redis backend
    ctx.stateManager = new RedisStateManager("redis://localhost:6379");
    console.log("[Plugin] Replaced InMemoryStateManager with RedisStateManager.");
  }
};

/**
 * 3. Final Execution Usage
 */
async function main() {
  // We feed the SDK client with our advanced configuration
  const client = new EvoluteseClient({
    tenantId: "acme-corp",
    // Because it's Open Core, you pass the Plugin which mutates the inner Runtime!
    plugins: [redisPersistencePlugin] 
  });

  await client.init();

  console.log("SDK Initialized with Distributed State Management.");

  // When 'execute' is called, it triggers the Agent Orquestrator which,
  // natively, will use `ctx.stateManager.createExecutionContext` routing to Redis.
  try {
    await client.execute({
      tenant_id: "acme-corp",
      intent: "someAgent.helloWorld",
      values: { name: "Samuel" }
    });
  } catch (error) {
    // Safe failure since we don't really have `someAgent.helloWorld` setup here
  }
}

if (require.main === module) {
  main().catch(console.error);
}
