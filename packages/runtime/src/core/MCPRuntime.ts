import { logger, type Connector, type ConnectorExecutionContext, type ConnectorRegistry, type ITenantConnectorRegistry } from "../shared/index";
import { BASE_CONNECTORS } from "../connectors/index";
import { ConnectorNotFoundError, ConnectorExecutionError } from "../errors";

export interface MCPRuntimeOptions {
  connectors?: ConnectorRegistry;
  externalDb?: any;
  dataProviderManager?: any;
  configManager?: any;
  /**
   * Injectable tenant connector registry.
   * OSS: omit — all tenants share base connectors.
   * Enterprise: pass TenantConnectorRegistry from @evolutese/connectors.
   */
  tenantConnectorRegistry?: ITenantConnectorRegistry;
}

export class MCPRuntime {
  private connectors = new Map<string, Connector>();
  private externalDb?: any;
  private dataProviderManager?: any;
  private configManager?: any;
  private tenantConnectorRegistry?: ITenantConnectorRegistry;

  constructor(options: MCPRuntimeOptions = {}) {
    this.externalDb = options.externalDb;
    this.dataProviderManager = options.dataProviderManager;
    this.configManager = options.configManager;
    this.tenantConnectorRegistry = options.tenantConnectorRegistry;

    if (options.connectors) {
      for (const [name, connector] of Object.entries(options.connectors)) {
        this.registerConnector(name, connector);
      }
    }

    logger.info(`[MCPRuntime] Initialized with ${this.connectors.size} connectors`);
  }

  registerConnector(name: string, connector: Connector): void {
    this.connectors.set(name, connector);
    logger.debug(`[MCPRuntime] Registered connector '${name}'`);
  }

  unregisterConnector(name: string): boolean {
    const removed = this.connectors.delete(name);
    if (removed) {
      logger.debug(`[MCPRuntime] Unregistered connector '${name}'`);
    }
    return removed;
  }

  getConnector(name: string): Connector {
    const connector = this.connectors.get(name);
    if (!connector) {
      throw new ConnectorNotFoundError(name);
    }
    return connector;
  }

  hasConnector(name: string): boolean {
    return this.connectors.has(name);
  }

  listConnectors(): string[] {
    return Array.from(this.connectors.keys());
  }

  getDataProviderManager(): any {
    return this.dataProviderManager;
  }

  getConfigManager(): any {
    return this.configManager;
  }

  async executeAgentAction(agent: { execute: (actionId: string, input: any, runtime: MCPRuntime) => Promise<any> | any }, actionId: string, input: any): Promise<any> {
    if (!agent || typeof agent.execute !== "function") {
      throw new Error("Invalid agent provided to executeAgentAction");
    }
    return agent.execute(actionId, input, this);
  }

  async execute<T = any>(
    connectorName: string,
    params: any,
    context?: ConnectorExecutionContext
  ): Promise<T> {
    let connector: Connector;

    const tenantId = context?.metadata?.tenantId || context?.input?.tenantId || context?.input?._metadata?.tenantId;
    if (tenantId && this.tenantConnectorRegistry) {
      const base = { ...BASE_CONNECTORS, ...Object.fromEntries(this.connectors) };
      const tenantConnector = await this.tenantConnectorRegistry.resolveTenantConnector(
        tenantId,
        connectorName,
        base
      );
      if (tenantConnector) {
        connector = tenantConnector;
        logger.debug(`[MCPRuntime] Resolved tenant-specific connector '${connectorName}' for tenant '${tenantId}'`);
      } else {
        connector = this.getConnector(connectorName);
      }
    } else {
      connector = this.getConnector(connectorName);
    }

    logger.debug(
      `[MCPRuntime] Executing action via connector '${connectorName}'`,
      context ? { agent: context.agent, action: context.action, intent: context.intent } : undefined
    );

    try {
      const result = await connector.execute(params, context);
      logger.debug(`[MCPRuntime] Successfully executed connector '${connectorName}'`);
      return result as T;
    } catch (error) {
      logger.error(`[MCPRuntime] Failed to execute connector '${connectorName}'`, {
        error: error instanceof Error ? error.message : String(error),
        context
      });
      throw new ConnectorExecutionError(connectorName, error as Error);
    }
  }

  /**
   * Executes another agent (cross-agent communication).
   * Wired to CoreRuntime.executeIntent() during bootstrap.
   */
  async executeAgent(_agentId: string, _actionId: string, _input: Record<string, any>): Promise<any> {
    throw new Error(
      "executeAgent not implemented. This should be wired to CoreRuntime.executeIntent() during bootstrap."
    );
  }

  async healthCheck(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};

    for (const [name] of Array.from(this.connectors)) {
      try {
        results[name] = true;
      } catch (error) {
        logger.warn(`[MCPRuntime] Health check failed for connector '${name}'`, { error });
        results[name] = false;
      }
    }

    if (this.dataProviderManager && typeof this.dataProviderManager.healthCheck === "function") {
      try {
        const dataProviderHealth = await this.dataProviderManager.healthCheck();
        for (const [name, isHealthy] of Object.entries(dataProviderHealth)) {
          results[`dataProvider:${name}`] = Boolean(isHealthy);
        }
      } catch (error) {
        logger.warn(`[MCPRuntime] Data provider health check failed`, { error });
      }
    }

    return results;
  }

  getStats(): Record<string, any> {
    const stats: Record<string, any> = {
      totalConnectors: this.connectors.size,
      connectorNames: this.listConnectors(),
    };

    if (this.dataProviderManager) {
      if (typeof this.dataProviderManager.listProviders === "function") {
        stats.dataProviders = this.dataProviderManager.listProviders();
      }
      if (typeof this.dataProviderManager.getDefaultProvider === "function") {
        stats.defaultDataProvider = this.dataProviderManager.getDefaultProvider();
      }
    }

    return stats;
  }
}

export default MCPRuntime;
