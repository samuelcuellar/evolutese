import { type Connector, type ConnectorExecutionContext } from "../shared/index";
import type { DataConnector } from "./types";
import { InMemoryDataConnector } from "./db/InMemoryDataConnector";

export interface DatabaseActionParams {
  provider?: string;
  table?: string;
  operation?: "insert" | "find" | "update" | "delete" | "insert_one" | "find_one" | "update_one" | "delete_one";
  data?: Record<string, any>;
  filter?: Record<string, any>;
}

export class DatabaseConnector implements Connector<DatabaseActionParams> {
  private dataProviders: Record<string, DataConnector>;

  constructor(dataProviders: Record<string, DataConnector> = {}) {
    this.dataProviders = dataProviders;
  }

  private async executeProvider(params: DatabaseActionParams, context?: ConnectorExecutionContext): Promise<any> {
    const providerName = params.provider ?? "memory";
    const provider = this.dataProviders[providerName];
    if (!provider) {
      throw new Error(`Unknown data provider '${providerName}'`);
    }
    // Map NoSQL aliases
    const table = params.table || (context?.metadata?.table as string) || (params as any).collection || "default";
    let operationRaw = params.operation;
    
    // Infer operation from aliases if not provided explicitly
    if (!operationRaw) {
      if ((params as any).insert) operationRaw = "insert";
      else if ((params as any).update) operationRaw = "update";
      else if ((params as any).delete) operationRaw = "delete";
      else operationRaw = "find";
    }

    let operation = operationRaw;

    // Normalize mapping: insert_one -> insert, update_one -> update, etc.
    if (operationRaw === "insert_one") operation = "insert";
    if (operationRaw === "update_one") operation = "update";
    if (operationRaw === "delete_one") operation = "delete";
    if (operationRaw === "find_one") operation = "find"; // Handle find_one if needed

    switch (operation) {
      case "insert": {
        // Support 'document' and 'insert' aliases for 'data'
        const payload = params.data || (params as any).insert || (params as any).document || context?.input;
        if (!payload) {
          throw new Error("Insert operation requires data payload");
        }
        return provider.insert(table, payload);
      }
      case "find": {
        return provider.find(table, params.filter ?? {});
      }
      case "update": {
        if (!params.filter && !params.data && !(params as any).update) {
          throw new Error("Update operation requires filter and update data");
        }
        // Support 'update' alias for 'data' (Mongo style uses 'update' for the modificator)
        const updateData = params.data || (params as any).update;
        // Hack: generic data connector expects literal object, Mongo $set syntax might fail if not handled by provider.
        // For In-Memory, we assume simple object or we strip $set?
        // Let's assume the provider handles it or we pass it through.
        // InMemory provider does Object.assign.
        // If updateData is { $set: { status: 'completed' } }, Object.assign will add keys '$set'... bad.
        // We should flatten $set if present for basic providers.
        let finalData = updateData;
        if (finalData && finalData.$set) {
          finalData = { ...finalData, ...finalData.$set };
          delete finalData.$set;
        }

        return provider.update(table, params.filter || {}, finalData);
      }
      case "delete": {
        if (!params.filter) {
          // allow delete all? maybe dangerous.
          // throw new Error("Delete operation requires filter");
        }
        return provider.delete(table, params.filter || {});
      }
      default:
        throw new Error(`Unsupported data operation '${operation}'`);
    }
  }

  async execute(params: DatabaseActionParams, context?: ConnectorExecutionContext): Promise<any> {
    if (!params.provider) params.provider = 'memory';
    return this.executeProvider(params, context);
  }
}

const databaseConnector = new DatabaseConnector({ memory: new InMemoryDataConnector() });
export default databaseConnector;
