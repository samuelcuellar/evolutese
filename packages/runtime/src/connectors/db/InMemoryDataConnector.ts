import { logger, type Connector, type ConnectorExecutionContext } from "../../shared/index";
import type { DataConnector } from "../types";

export class InMemoryDataConnector implements DataConnector, Connector {
  public readonly name = 'memory';
  private tables = new Map<string, Record<string, any>[]>()
  private idCounter = 0;

  private getTable(table: string): Record<string, any>[] {
    if (!this.tables.has(table)) {
      this.tables.set(table, []);
    }
    return this.tables.get(table)!;
  }

  private matches(doc: Record<string, any>, filter: Record<string, any>): boolean {
    if (!filter || Object.keys(filter).length === 0) return true;
    return Object.entries(filter).every(([key, value]) => {
      if (value === undefined || value === null || value === "") return true;
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const gte = value.$gte ?? value.$min;
        const lte = value.$lte ?? value.$max;
        if (gte !== undefined && doc[key] < gte) return false;
        if (lte !== undefined && doc[key] > lte) return false;
        return true;
      }
      return doc[key] === value;
    });
  }

  async insert(table: string, doc: Record<string, any>): Promise<any> {
    const stored = { ...doc, _id: doc._id ?? `mem_${++this.idCounter}` };
    this.getTable(table).push(stored);

    logger.info(`[InMemoryDataConnector] Inserted into ${table}`, { id: stored._id, doc: stored });

    // Return the full stored object so upstream actions get the real data
    return stored;
  }

  async find(table: string, filter: Record<string, any> = {}): Promise<any[]> {
    const results = this.getTable(table).filter((doc) => this.matches(doc, filter));
    logger.debug(`[InMemoryDataConnector] Found ${results.length} docs in ${table}`, { filter });
    return results;
  }

  async update(table: string, filter: Record<string, any>, data: Record<string, any>): Promise<any> {
    const docs = this.getTable(table);
    const doc = docs.find((candidate) => this.matches(candidate, filter));
    if (!doc) {
      logger.warn(`[InMemoryDataConnector] Update failed: No match in ${table}`, { filter });
      return { matchedCount: 0, modifiedCount: 0 };
    }
    Object.assign(doc, data);
    logger.info(`[InMemoryDataConnector] Updated doc in ${table}`, { id: doc._id, updates: data });
    return { matchedCount: 1, modifiedCount: 1 };
  }

  async delete(table: string, filter: Record<string, any>): Promise<any> {
    const docs = this.getTable(table);
    const index = docs.findIndex((doc) => this.matches(doc, filter));
    if (index === -1) {
      logger.warn(`[InMemoryDataConnector] Delete failed: No match in ${table}`, { filter });
      return { deletedCount: 0 };
    }
    const removed = docs.splice(index, 1);
    logger.info(`[InMemoryDataConnector] Deleted doc from ${table}`, { id: removed[0]._id });
    return { deletedCount: 1 };
  }

  async execute(params: any, _context?: ConnectorExecutionContext): Promise<any> {
    if (!params || typeof params !== "object") {
      throw new Error("Memory connector requires params");
    }

    const table = params.table || params.collection || "default";

    if (params.operation === "insert" || params.insert) {
      return this.insert(table, params.data || params.insert);
    }

    if (params.operation === "find" || params.find !== undefined) {
      return this.find(table, params.filter || params.find || {});
    }

    if (params.operation === "update" || params.update) {
      const updateData = params.data || (params.update?.data) || params.update;
      const filter = params.filter || (params.update?.filter) || {};
      return this.update(table, filter, updateData);
    }

    if (params.operation === "delete" || params.delete !== undefined) {
      return this.delete(table, params.filter || params.delete || {});
    }

    throw new Error(`Unsupported operation: ${params.operation}`);
  }

  async healthCheck(): Promise<boolean> {
    try {
      // Simple health check - verify we can create and access a test table
      const testTable = '__health_check__';
      await this.insert(testTable, { test: true });
      const result = await this.find(testTable, { test: true });
      await this.delete(testTable, { test: true });
      return result.length > 0;
    } catch (error) {
      return false;
    }
  }
}

export default InMemoryDataConnector;
