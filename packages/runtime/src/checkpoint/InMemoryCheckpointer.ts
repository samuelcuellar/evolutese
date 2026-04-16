import type { DataState, StateSnapshot, ICheckpointer } from "../shared/index";

/**
 * InMemoryCheckpointer — zero-dependency ICheckpointer backed by a plain Map.
 *
 * Stores `StateSnapshot` objects (data state + topology + execution state) in memory.
 * Lost on process exit.  For production, replace with a Postgres/Redis-backed
 * implementation that satisfies the same `ICheckpointer<D>` interface.
 */
export class InMemoryCheckpointer<D extends DataState = DataState>
    implements ICheckpointer<D> {

    private readonly _store = new Map<string, StateSnapshot<D>>();

    async save(snapshot: StateSnapshot<D>): Promise<void> {
        this._store.set(snapshot.executionId, snapshot);
    }

    async load(executionId: string): Promise<StateSnapshot<D> | null> {
        return this._store.get(executionId) ?? null;
    }

    async delete(executionId: string): Promise<void> {
        this._store.delete(executionId);
    }

    async list(graphId?: string): Promise<StateSnapshot<D>[]> {
        const all = [...this._store.values()];
        // graphId filter — compare against topology.startNode's id or executionId prefix
        return graphId
            ? all.filter(s => s.executionId.startsWith(graphId))
            : all;
    }

    get size(): number { return this._store.size; }
    clear(): void { this._store.clear(); }
}
