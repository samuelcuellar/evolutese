import { v4 as uuidv4 } from 'uuid';
import { logger } from "../shared/index";

/**
 * Execution state lifecycle enum
 * Represents the current state of an intent execution
 */
export type ExecutionState = "PENDING" | "INCOMPLETE" | "READY" | "EXECUTING" | "DONE" | "ERROR" | "WAITING_FOR_INPUT";

/**
 * Audit log entry for tracking execution events
 */
export interface AuditEntry {
  timestamp: string;
  type: string;
  message: string;
  data?: Record<string, unknown>;
}

/**
 * Summary of execution context with safe metadata only
 * Used for listing executions without exposing sensitive data
 */
export interface ExecutionSummary {
  /** Unique identifier for this execution */
  executionId: string;
  /** ID of the agent handling this execution */
  agentId: string;
  /** ID of the specific intent being executed */
  intentId: string;
  /** Current state in the execution lifecycle */
  state: ExecutionState;
  /** ISO timestamp when execution was created */
  createdAt: string;
  /** ISO timestamp when execution was last updated */
  updatedAt: string;
}

/**
 * Complete execution context for an intent
 * Tracks the full lifecycle and state of an execution
 */
export interface ExecutionContext {
  /** Unique identifier for this execution */
  executionId: string;
  /** ID of the agent handling this execution */
  agentId: string;
  /** ID of the specific intent being executed */
  intentId: string;
  /** Current state in the execution lifecycle */
  state: ExecutionState;
  /** Current payload (may be partial or complete) */
  payload: Record<string, unknown>;
  /** List of fields that are missing for completion */
  missingFields?: string[];
  /** Field-specific validation errors */
  fieldErrors?: Record<string, string[]>;
  /** Cross-field validation errors */
  crossErrors?: string[];
  /** Final result of the execution (if completed) */
  result?: unknown;
  /** ISO timestamp when execution was created */
  createdAt: string;
  /** ISO timestamp when execution was last updated */
  updatedAt: string;
  /** Chronological log of all events in this execution */
  auditLog: AuditEntry[];
}

/**
 * Interface for state management implementations
 * Defines the contract for managing execution lifecycle and persistence
 */
export interface IStateManager {
  /**
   * Creates a new execution context for an intent
   * @param agentId - ID of the agent that will handle the execution
   * @param intentId - ID of the specific intent to execute
   * @param payload - Initial payload data
   * @returns Promise resolving to the unique execution ID
   */
  createExecutionContext(agentId: string, intentId: string, payload: Record<string, unknown>): Promise<string>;

  /**
   * Updates the state of an existing execution
   * @param executionId - Unique identifier of the execution
   * @param newState - New state to transition to
   * @param data - Optional partial data to update in the context
   * @returns Promise that resolves when update is complete
   */
  updateState(executionId: string, newState: ExecutionState, data?: Partial<ExecutionContext>): Promise<void>;

  /**
   * Retrieves the current state of an execution
   * @param executionId - Unique identifier of the execution
   * @returns Promise resolving to the execution context or null if not found
   */
  getState(executionId: string): Promise<ExecutionContext | null>;

  /**
   * Appends an audit entry to an execution's log
   * @param executionId - Unique identifier of the execution
   * @param logEntry - Audit entry to append
   * @returns Promise that resolves when entry is added
   */
  appendAuditEntry(executionId: string, logEntry: AuditEntry): Promise<void>;

  /**
   * Retrieves all executions for a specific agent
   * @param agentId - ID of the agent
   * @returns Promise resolving to array of execution contexts
   */
  getExecutionsByAgent(agentId: string): Promise<ExecutionContext[]>;

  /**
   * Retrieves executions by state
   * @param state - Execution state to filter by
   * @returns Promise resolving to array of execution contexts
   */
  getExecutionsByState(state: ExecutionState): Promise<ExecutionContext[]>;

  /**
   * Retrieves the audit log for a specific execution
   * @param executionId - Unique identifier of the execution
   * @returns Promise resolving to array of audit entries
   */
  getAuditLog(executionId: string): Promise<AuditEntry[]>;

  /**
   * Lists all executions with safe metadata only
   * @returns Promise resolving to array of execution summaries
   */
  listExecutions(): Promise<ExecutionSummary[]>;

  /**
   * Retrieves all executions with full context (development only)
   * @returns Promise resolving to array of full execution contexts
   */
  getAllExecutions(): Promise<ExecutionContext[]>;

  /**
   * Cleans up completed or errored executions older than specified time
   * @param olderThanMs - Age threshold in milliseconds
   * @returns Promise resolving to number of cleaned up executions
   */
  cleanup(olderThanMs: number): Promise<number>;
}

/**
 * In-memory implementation of StateManager
 * Stores execution contexts in memory using a Map
 * Suitable for development and single-instance deployments
 */
export class InMemoryStateManager implements IStateManager {
  private executions = new Map<string, ExecutionContext>();

  /**
   * Creates a new execution context
   */
  async createExecutionContext(agentId: string, intentId: string, payload: Record<string, unknown>): Promise<string> {
    const executionId = uuidv4();
    const now = new Date().toISOString();

    logger.debug(`[StateManager] Creating execution context: ${executionId} for ${agentId}.${intentId}`);

    const context: ExecutionContext = {
      executionId,
      agentId,
      intentId,
      state: "PENDING",
      payload,
      createdAt: now,
      updatedAt: now,
      auditLog: []
    };

    this.executions.set(executionId, context);

    return executionId;
  }

  /**
   * Updates the state of an execution
   */
  async updateState(executionId: string, newState: ExecutionState, data?: Partial<ExecutionContext>): Promise<void> {
    const context = this.executions.get(executionId);
    if (!context) {
      throw new Error(`Execution context not found: ${executionId}`);
    }

    const previousState = context.state;
    const now = new Date().toISOString();

    if (previousState !== newState) {
      logger.debug(`[StateManager] State transition ${executionId}: ${previousState} -> ${newState}`);
    }

    // Update the context
    Object.assign(context, data, {
      state: newState,
      updatedAt: now
    });
  }

  /**
   * Retrieves execution context by ID
   */
  async getState(executionId: string): Promise<ExecutionContext | null> {
    const context = this.executions.get(executionId);
    if (!context) return null;
    return {
      ...context,
      payload: { ...context.payload },
      auditLog: context.auditLog.map(e => ({ ...e })),
    };
  }

  /**
   * Appends an audit entry to an execution
   */
  async appendAuditEntry(executionId: string, logEntry: AuditEntry): Promise<void> {
    const context = this.executions.get(executionId);
    if (!context) {
      throw new Error(`Execution context not found: ${executionId}`);
    }

    context.auditLog.push({ ...logEntry });
    context.updatedAt = new Date().toISOString();
  }

  /**
   * Retrieves all executions for a specific agent
   */
  async getExecutionsByAgent(agentId: string): Promise<ExecutionContext[]> {
    const results: ExecutionContext[] = [];

    for (const context of this.executions.values()) {
      if (context.agentId === agentId) {
        results.push({ ...context }); // Return copies
      }
    }

    return results;
  }

  /**
   * Retrieves executions by state
   */
  async getExecutionsByState(state: ExecutionState): Promise<ExecutionContext[]> {
    const results: ExecutionContext[] = [];

    for (const context of this.executions.values()) {
      if (context.state === state) {
        results.push({ ...context }); // Return copies
      }
    }

    return results;
  }

  /**
   * Retrieves the audit log for a specific execution
   */
  async getAuditLog(executionId: string): Promise<AuditEntry[]> {
    const context = this.executions.get(executionId);
    if (!context) {
      throw new Error(`Execution context not found: ${executionId}`);
    }

    // Return a deep copy of the audit log to prevent external mutations
    return context.auditLog.map(entry => ({ ...entry }));
  }

  /**
   * Lists all executions with safe metadata only
   */
  async listExecutions(): Promise<ExecutionSummary[]> {
    const results: ExecutionSummary[] = [];

    for (const context of this.executions.values()) {
      results.push({
        executionId: context.executionId,
        agentId: context.agentId,
        intentId: context.intentId,
        state: context.state,
        createdAt: context.createdAt,
        updatedAt: context.updatedAt
      });
    }

    return results;
  }

  /**
   * Retrieves all executions with full context (development only)
   */
  async getAllExecutions(): Promise<ExecutionContext[]> {
    const results: ExecutionContext[] = [];

    for (const context of this.executions.values()) {
      // Return deep copies to prevent external mutations
      results.push({
        ...context,
        auditLog: context.auditLog.map(entry => ({ ...entry }))
      });
    }

    return results;
  }

  /**
   * Cleans up old completed or errored executions
   */
  async cleanup(olderThanMs: number): Promise<number> {
    const cutoffTime = new Date(Date.now() - olderThanMs);
    let cleanedCount = 0;

    for (const [executionId, context] of this.executions.entries()) {
      const updatedAt = new Date(context.updatedAt);
      const isOld = updatedAt <= cutoffTime;
      const isCompleted = context.state === "DONE" || context.state === "ERROR";

      if (isOld && isCompleted) {
        this.executions.delete(executionId);
        cleanedCount++;
      }
    }

    return cleanedCount;
  }

  /**
   * Gets statistics about current executions
   */
  getStats(): Record<string, unknown> {
    const stats = {
      total: this.executions.size,
      byState: {} as Record<ExecutionState, number>
    };

    // Initialize state counts
    const states: ExecutionState[] = ["PENDING", "INCOMPLETE", "READY", "EXECUTING", "DONE", "ERROR"];
    states.forEach(state => stats.byState[state] = 0);

    // Count executions by state
    for (const context of this.executions.values()) {
      stats.byState[context.state]++;
    }

    return stats;
  }

  /**
   * Clears all execution contexts (useful for testing)
   */
  clear(): void {
    this.executions.clear();
  }
}

/**
 * Default state manager instance
 * Can be replaced with different implementations (MongoDB, PostgreSQL, etc.)
 */
export const stateManager = new InMemoryStateManager();

export default stateManager;
