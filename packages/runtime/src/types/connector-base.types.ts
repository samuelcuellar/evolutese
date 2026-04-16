import type { Connector, ConnectorRegistry, TenantToolConfig, ToolDefinition } from "./connector.types";

/**
 * Core interface for data-oriented connectors (DB, Mongo, etc)
 */
export interface DataConnector {
  insert(table: string, doc: Record<string, any>): Promise<any>;
  find(table: string, filter?: Record<string, any>): Promise<any[]>;
  update(table: string, filter: Record<string, any>, data: Record<string, any>): Promise<any>;
  delete(table: string, filter: Record<string, any>): Promise<any>;
}

export default DataConnector;

/**
 * ITenantConnectorRegistry — pluggable contract for per-tenant connector resolution.
 *
 * The OSS default is NoOpTenantConnectorRegistry (in @evolutese/runtime), which returns
 * base connectors unchanged. The enterprise implementation (in @evolutese/connectors)
 * allows each tenant to supply its own connector configurations (e.g. their own MongoDB).
 *
 * Inject a custom implementation via bootstrapRuntime({ tenantConnectorRegistry }).
 */
export interface ITenantConnectorRegistry {
  /**
   * Register a connector type in the catalog (e.g. "mongo", "postgres").
   */
  registerConnector(def: ToolDefinition): void;

  /**
   * Get all registered connector definitions.
   */
  getConnectorsCatalog(): ToolDefinition[];

  /**
   * Configure or update a connector for a specific tenant.
   */
  configureConnector(tenantId: string, config: TenantToolConfig): void;

  /**
   * Remove a connector configuration for a tenant.
   */
  removeConnector(tenantId: string, connectorId: string): void;

  /**
   * Get all connector configs for a specific tenant.
   */
  getTenantConnectors(tenantId: string): TenantToolConfig[];

  /**
   * Resolve the connector instance for a tenant, mixing in its configuration.
   * Returns null if not configured, disabled, or unavailable (OSS mode).
   */
  resolveTenantConnector(
    tenantId: string,
    connectorId: string,
    baseConnectors: ConnectorRegistry
  ): Promise<Connector | null>;

  /**
   * Test a connector configuration without persisting it.
   */
  testConnection(
    connectorType: string,
    config: Record<string, any>,
    baseConnectors: ConnectorRegistry
  ): Promise<{ success: boolean; message?: string }>;
}
