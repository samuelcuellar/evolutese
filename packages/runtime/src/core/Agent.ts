import { ExecutionTraceEvent } from "../shared/index";

/**
 * Base Agent interface/class for headless execution.
 * This is the "CPU" of the system, agnostic to high-level abstractions like 'intents'.
 */
export interface AgentEvent {
  type: string;
  payload?: any;
  metadata?: Record<string, any>;
}

export interface AgentState {
  status: 'idle' | 'running' | 'error';
  lastResult?: any;
  context?: Record<string, any>;
}

export interface AgentOptions {
  id: string;
  handler: (event: AgentEvent, context: any) => Promise<any>;
  onEvent?: (event: ExecutionTraceEvent) => void;
}

export class Agent {
  public readonly id: string;
  private handler: (event: AgentEvent, context: any) => Promise<any>;
  private onEvent?: (event: ExecutionTraceEvent) => void;
  private state: AgentState = { status: 'idle' };

  constructor(options: AgentOptions) {
    this.id = options.id;
    this.handler = options.handler;
    this.onEvent = options.onEvent;
  }

  /**
   * Raw execution entry point. No intent parsing, just event processing.
   */
  async handle(event: AgentEvent): Promise<any> {
    this.state.status = 'running';
    try {
      if (this.onEvent) {
        this.onEvent({
          type: 'STEP_START',
          agentId: this.id,
          stepId: 'process_event',
          message: `Processing event: ${event.type}`,
          timestamp: new Date().toISOString()
        });
      }

      const result = await this.handler(event, event.metadata || {});

      this.state.status = 'idle';
      this.state.lastResult = result;

      if (this.onEvent) {
        this.onEvent({
          type: 'STEP_COMPLETE',
          agentId: this.id,
          stepId: 'process_event',
          message: `Finished processing event: ${event.type}`,
          timestamp: new Date().toISOString(),
          data: result
        });
      }

      return result;
    } catch (error) {
      this.state.status = 'error';
      throw error;
    }
  }

  getState(): AgentState {
    return { ...this.state };
  }
}
