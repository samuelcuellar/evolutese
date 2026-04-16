import databaseConnector from "./db.connector";
import mailConnector from "./mail.connector";
import apiConnector from "./api.connector";
import llmConnector from "./llm.connector";
import type { ConnectorRegistry } from "../shared/index";

export { InMemoryDataConnector } from "./db/InMemoryDataConnector";

const connectors: ConnectorRegistry = {
  db: databaseConnector,
  mail: mailConnector,
  api: apiConnector,
  llm: llmConnector,
};

export const BASE_CONNECTORS = connectors;

export function createBaseConnectorRegistry(): ConnectorRegistry {
  return { ...connectors };
}

/**
 * Creates a ConnectorRegistry for the runtime.
 * In OSS version, this is equivalent to createBaseConnectorRegistry.
 * Enterprise logic with tool registration and tenant-overrides is now in @evolutese/connectors.
 */
export default connectors;

