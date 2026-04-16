export interface ToolDefinition {
    id: string;
    name: string;
    description?: string;
    connectorType: string;
    configSchema?: Record<string, any>;
    defaultConfig?: Record<string, any>;
}

export interface TenantToolConfig {
    toolId: string;
    tenantId: string;
    config: Record<string, any>;
    enabled: boolean;
    createdAt?: string;
}

export interface ConnectorExecutionContext {
    agent?: string;
    action?: string;
    intent?: string;
    input?: Record<string, any>;
    metadata?: Record<string, any>;
}

export interface Connector<TParams = any, TResult = any> {
    execute(params: TParams, context?: ConnectorExecutionContext): Promise<TResult> | TResult;
    test?(config: Record<string, any>): Promise<{ success: boolean; message?: string }>;
}

export type ConnectorRegistry = Record<string, Connector>;
