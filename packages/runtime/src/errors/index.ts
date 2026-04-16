export class ConnectorNotFoundError extends Error {
  constructor(connectorName: string) {
    super(`Connector '${connectorName}' not found`);
    this.name = 'ConnectorNotFoundError';
  }
}

export class ConnectorExecutionError extends Error {
  public readonly connectorName: string;
  public readonly originalError: Error;

  constructor(connectorName: string, originalError: Error) {
    super(`Failed to execute connector '${connectorName}': ${originalError.message}`);
    this.name = 'ConnectorExecutionError';
    this.connectorName = connectorName;
    this.originalError = originalError;
  }
}

export class DataProviderNotFoundError extends Error {
  constructor(providerName: string) {
    super(`Data provider '${providerName}' not found`);
    this.name = 'DataProviderNotFoundError';
  }
}

export class DataProviderExecutionError extends Error {
  public readonly providerName: string;
  public readonly operation: string;
  public readonly originalError: Error;

  constructor(providerName: string, operation: string, originalError: Error) {
    super(`Failed to execute ${operation} on provider '${providerName}': ${originalError.message}`);
    this.name = 'DataProviderExecutionError';
    this.providerName = providerName;
    this.operation = operation;
    this.originalError = originalError;
  }
}

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(`Configuration error: ${message}`);
    this.name = 'ConfigurationError';
  }
}

export class AgentExecutionError extends Error {
  public readonly agentId: string;
  public readonly actionId: string;
  public readonly originalError: Error;

  constructor(agentId: string, actionId: string, originalError: Error) {
    super(`Failed to execute action '${actionId}' on agent '${agentId}': ${originalError.message}`);
    this.name = 'AgentExecutionError';
    this.agentId = agentId;
    this.actionId = actionId;
    this.originalError = originalError;
  }
}

export class ValidationError extends Error {
  public readonly field: string;
  public readonly value: any;

  constructor(field: string, value: any, message: string) {
    super(`Validation error for field '${field}': ${message}`);
    this.name = 'ValidationError';
    this.field = field;
    this.value = value;
  }
}
