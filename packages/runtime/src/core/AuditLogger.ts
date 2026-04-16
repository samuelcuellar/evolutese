import { IStateManager, AuditEntry } from './StateManager';

/**
 * AuditLogger is responsible for creating and formatting audit log entries
 * It delegates storage to StateManager but handles all audit logic
 */
export class AuditLogger {
  constructor(private stateManager: IStateManager) {}

  /**
   * Log lifecycle events (execution creation, state transitions)
   */
  async logLifecycle(executionId: string, message: string, data?: any): Promise<void> {
    await this.appendLogEntry(executionId, "LIFECYCLE", message, data);
  }

  /**
   * Log negotiation events (intent parsing, validation, completion)
   */
  async logNegotiation(executionId: string, message: string, data?: any): Promise<void> {
    await this.appendLogEntry(executionId, "NEGOTIATION", message, data);
  }

  /**
   * Log validation events (field validation, schema validation)
   */
  async logValidation(executionId: string, message: string, data?: any): Promise<void> {
    await this.appendLogEntry(executionId, "VALIDATION", message, data);
  }

  /**
   * Log execution events (action execution, results)
   */
  async logExecution(executionId: string, message: string, data?: any): Promise<void> {
    await this.appendLogEntry(executionId, "EXECUTION", message, data);
  }

  /**
   * Log error events (failures, exceptions)
   */
  async logError(executionId: string, message: string, data?: any): Promise<void> {
    await this.appendLogEntry(executionId, "ERROR", message, data);
  }

  /**
   * Log completion events (successful completion)
   */
  async logDone(executionId: string, message: string, data?: any): Promise<void> {
    await this.appendLogEntry(executionId, "DONE", message, data);
  }

  /**
   * Private method that creates the final audit entry and delegates storage to StateManager
   * This is where all audit formatting logic is centralized
   */
  private async appendLogEntry(executionId: string, type: string, message: string, data?: any): Promise<void> {
    const entry: AuditEntry = {
      timestamp: new Date().toISOString(),
      type,
      message,
      data
    };

    // Optional debug console output
    if (process.env.AUDIT_DEBUG === "true") {
      console.log(
        "[AUDIT]",
        executionId,
        entry.type,
        entry.message,
        entry.data ?? ""
      );
    }

    // Delegate storage to StateManager
    await this.stateManager.appendAuditEntry(executionId, entry);
  }
}
