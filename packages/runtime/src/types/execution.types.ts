export type ExecutionTraceEventType =
    | 'STEP_START'
    | 'STEP_COMPLETE'
    | 'EXECUTION_COMPLETE'
    | 'ERROR';

export interface ExecutionTraceEvent {
    type: ExecutionTraceEventType;
    stepId?: string; // id of the step from the flow
    agentId?: string; // which agent is running
    message?: string; // human readable message
    data?: any; // any contextual data
    timestamp: string;
}
