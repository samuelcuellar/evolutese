import type { Collection, Db, Document, UpdateFilter } from "mongodb";
import { logger, type Connector, type ConnectorExecutionContext, type DataConnector } from "@evolutese/runtime";

type AnyDoc = Record<string, any>;

const DEFAULT_COLLECTION = "default";

function resolveCollectionName(raw: unknown, fallback: string = DEFAULT_COLLECTION): string {
  if (typeof raw === "string" && raw.trim().length > 0) return raw.trim();
  if (fallback?.trim().length > 0) return fallback.trim();
  throw new Error("Mongo connector requires a collection name");
}

export class MongoConnector implements Connector, DataConnector {
  private db: Db;
  private defaultCollection: string;

  constructor(db: Db, defaultCollection: string = DEFAULT_COLLECTION) {
    this.db = db;
    this.defaultCollection = defaultCollection?.trim() || DEFAULT_COLLECTION;
  }

  private getCollection(name?: string): Collection<Document> {
    return this.db.collection(resolveCollectionName(name, this.defaultCollection));
  }

  async insert(table: string, doc: AnyDoc): Promise<any> {
    return this.getCollection(table).insertOne(doc);
  }

  async find(table: string, filter: AnyDoc = {}): Promise<any[]> {
    return this.getCollection(table).find(filter).toArray();
  }

  async update(table: string, filter: AnyDoc, data: AnyDoc): Promise<any> {
    return this.getCollection(table).updateOne(filter, { $set: data } as UpdateFilter<Document>);
  }

  async delete(table: string, filter: AnyDoc): Promise<any> {
    return this.getCollection(table).deleteOne(filter);
  }

  async execute(params: any, _context?: ConnectorExecutionContext): Promise<any> {
    if (!params || typeof params !== "object") throw new Error("Mongo connector requires params");

    const collection = resolveCollectionName(params.collection, this.defaultCollection);
    const hasValidParam = (p: any) => p !== null && p !== undefined && typeof p === "object" && Object.keys(p).length > 0;

    if (hasValidParam(params.insert)) return this.insert(collection, params.insert);

    if (params.find !== undefined) {
      let cursor = this.getCollection(collection).find(params.find || {});
      if (params.sort)  cursor = cursor.sort(params.sort);
      if (params.limit) cursor = cursor.limit(params.limit);
      return cursor.toArray();
    }

    if (hasValidParam(params.update)) {
      const { filter, data } = params.update;
      if (!filter || !data) throw new Error("Mongo update requires filter and data");
      return this.update(collection, filter, data);
    }

    if (params.delete !== undefined) return this.delete(collection, params.delete || {});
    if (params.collection)          return this.find(collection, {});

    throw new Error("Unsupported Mongo action. Use: find, insert, update, delete");
  }

  async test(): Promise<{ success: boolean; message?: string }> {
    try {
      await this.db.command({ ping: 1 });
      return { success: true, message: "MongoDB connection verified" };
    } catch (err: any) {
      return { success: false, message: `MongoDB ping failed: ${err.message}` };
    }
  }
}

export class InMemoryMongoConnector implements Connector, DataConnector {
  private documents: Map<string, AnyDoc[]> = new Map();
  private idCounter = 0;
  private defaultCollection: string;

  constructor(defaultCollection: string = DEFAULT_COLLECTION) {
    this.defaultCollection = defaultCollection?.trim() || DEFAULT_COLLECTION;
  }

  private getTable(table?: string): AnyDoc[] {
    const name = resolveCollectionName(table, this.defaultCollection);
    if (!this.documents.has(name)) this.documents.set(name, []);
    return this.documents.get(name)!;
  }

  private matches(doc: AnyDoc, filter: AnyDoc): boolean {
    if (!filter || Object.keys(filter).length === 0) return true;
    return Object.entries(filter).every(([key, value]) => {
      if (value === undefined || value === null || value === "") return true;
      const docValue = doc[key];
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const gte = value.$gte ?? value.$min;
        const lte = value.$lte ?? value.$max;
        if (gte !== undefined && docValue < Number(gte)) return false;
        if (lte !== undefined && docValue > Number(lte)) return false;
        return true;
      }
      return docValue === value;
    });
  }

  async insert(table: string, doc: AnyDoc): Promise<any> {
    const stored = { ...doc, _id: doc._id ?? `mock_${++this.idCounter}` };
    this.getTable(table).push(stored);
    logger.debug(`[InMemoryMongo] Inserted into '${table}'`, { id: stored._id });
    return { acknowledged: true, insertedId: stored._id };
  }

  async find(table: string, filter: AnyDoc = {}): Promise<any[]> {
    const results = this.getTable(table).filter((doc) => this.matches(doc, filter));
    logger.debug(`[InMemoryMongo] Find in '${table}' matched ${results.length} docs`);
    return results;
  }

  async update(table: string, filter: AnyDoc, data: AnyDoc): Promise<any> {
    const doc = this.getTable(table).find((d) => this.matches(d, filter));
    if (doc) { Object.assign(doc, data); return { matchedCount: 1, modifiedCount: 1 }; }
    return { matchedCount: 0, modifiedCount: 0 };
  }

  async delete(table: string, filter: AnyDoc): Promise<any> {
    const docs = this.getTable(table);
    const index = docs.findIndex((doc) => this.matches(doc, filter));
    if (index >= 0) { docs.splice(index, 1); return { deletedCount: 1 }; }
    return { deletedCount: 0 };
  }

  async execute(params: any, _context?: ConnectorExecutionContext): Promise<any> {
    if (!params || typeof params !== "object") throw new Error("Mongo connector requires params");

    const collection = resolveCollectionName(params.collection, this.defaultCollection);

    if (params.insert) return this.insert(collection, params.insert);

    if (params.find !== undefined) {
      let results = await this.find(collection, params.find || {});
      if (params.sort && typeof params.sort === "object") {
        const [key] = Object.keys(params.sort);
        if (key) {
          const dir = params.sort[key] === -1 || params.sort[key] === "desc" ? -1 : 1;
          results.sort((a, b) => {
            if (a[key] === b[key]) return 0;
            if (a[key] == null) return dir;
            if (b[key] == null) return -dir;
            return a[key] < b[key] ? -dir : dir;
          });
        }
      }
      if (params.limit) results = results.slice(0, params.limit);
      return results;
    }

    if (params.update) {
      const { filter, data } = params.update;
      return this.update(collection, filter || {}, data || {});
    }

    if (params.delete)    return this.delete(collection, params.delete || {});
    if (params.collection) return this.find(collection, {});

    throw new Error("Unsupported Mongo action. Use: find, insert, update, delete");
  }

  async test(): Promise<{ success: boolean; message?: string }> {
    return { success: true, message: "In-memory MongoDB is active" };
  }
}

/**
 * Factory — returns a real MongoConnector if a Db instance is provided,
 * otherwise falls back to InMemoryMongoConnector (useful for dev/testing).
 */
export function buildMongoConnector(
  db: Db | null | undefined,
  defaultCollection: string = DEFAULT_COLLECTION
): Connector {
  return db
    ? new MongoConnector(db, defaultCollection)
    : new InMemoryMongoConnector(defaultCollection);
}

/**
 * Async factory that accepts a config object.
 * Falls back to in-memory when no connectionString is provided.
 *
 * @example
 * const mongo = await buildMongoConnectorFromConfig({
 *   connectionString: process.env.MONGO_URI,
 *   dbName: "mydb",
 * });
 */
export async function buildMongoConnectorFromConfig(config: {
  connectionString?: string;
  dbName?: string;
  defaultCollection?: string;
  provider?: string;
}): Promise<Connector> {
  if (config.provider === "memory" || !config.connectionString) {
    logger.info("[MongoConnector] Using in-memory store (no connectionString provided)");
    return new InMemoryMongoConnector(config.defaultCollection);
  }
  const { MongoClient } = await import("mongodb");
  const client = new MongoClient(config.connectionString);
  await client.connect();
  const db = client.db(config.dbName);
  logger.info("[MongoConnector] Connected to MongoDB", { dbName: config.dbName });
  return new MongoConnector(db, config.defaultCollection);
}
