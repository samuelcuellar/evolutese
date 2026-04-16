import type { DataState, StateSnapshot, ICheckpointer } from "../shared/index";

/**
 * NamespacedCheckpointer — wraps any ICheckpointer with a tenant/scope prefix.
 *
 * ```ts
 * const base     = new InMemoryCheckpointer();
 * const tenantA  = new NamespacedCheckpointer(base, 'acme');
 * const tenantB  = new NamespacedCheckpointer(base, 'globex');
 * // keys stored as "acme:<executionId>", "globex:<executionId>"
 * ```
 */
export class NamespacedCheckpointer<D extends DataState = DataState>
    implements ICheckpointer<D> {

    constructor(
        private readonly _inner: ICheckpointer<D>,
        private readonly _ns: string
    ) { }

    private _key(id: string): string { return `${this._ns}:${id}`; }
    private _strip(id: string): string {
        const prefix = `${this._ns}:`;
        return id.startsWith(prefix) ? id.slice(prefix.length) : id;
    }

    async save(snapshot: StateSnapshot<D>): Promise<void> {
        return this._inner.save({ ...snapshot, executionId: this._key(snapshot.executionId) });
    }

    async load(executionId: string): Promise<StateSnapshot<D> | null> {
        const s = await this._inner.load(this._key(executionId));
        return s ? { ...s, executionId: this._strip(s.executionId) } : null;
    }

    async delete(executionId: string): Promise<void> {
        return this._inner.delete(this._key(executionId));
    }

    async list(graphId?: string): Promise<StateSnapshot<D>[]> {
        const prefix = `${this._ns}:`;
        const all = await this._inner.list(graphId);
        return all
            .filter(s => s.executionId.startsWith(prefix))
            .map(s => ({ ...s, executionId: this._strip(s.executionId) }));
    }
}
