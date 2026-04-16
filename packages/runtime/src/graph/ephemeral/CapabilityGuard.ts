import type { CapabilityToken, DataState, GraphPatch } from "../../shared/index";

/**
 * CapabilityGuard — enforces Capability Tokens at the boundary of an E-Node.
 *
 * Responsibilities:
 *  - Build a restricted read-view of DataState (only permitted fields visible)
 *  - Validate returned state updates (only permitted write fields allowed)
 *  - Gate ctx.evolve(), ctx.route(), ctx.interrupt() by token presence
 *
 * Design: pure functions, no side effects, no external dependencies.
 * All enforcement is synchronous — no async, no I/O.
 */
export class CapabilityGuard<D extends DataState = DataState> {

    private readonly _readAll: boolean;
    private readonly _writeAll: boolean;
    private readonly _readScope: Set<string>;
    private readonly _writeScope: Set<string>;
    readonly canEvolve: boolean;
    readonly canRoute: boolean;
    readonly canInterrupt: boolean;

    constructor(capabilities: CapabilityToken[]) {
        this._readAll    = false;
        this._writeAll   = false;
        this._readScope  = new Set();
        this._writeScope = new Set();
        this.canEvolve   = false;
        this.canRoute    = false;
        this.canInterrupt = false;

        // Mutable assignments during construction — TS strict workaround
        let re = false, we = false, evo = false, ro = false, intr = false;

        for (const token of capabilities) {
            switch (token.type) {
                case 'READ_STATE':
                    if (!token.scope || token.scope.length === 0) { re = true; }
                    else token.scope.forEach(f => this._readScope.add(f));
                    break;
                case 'WRITE_STATE':
                    if (!token.scope || token.scope.length === 0) { we = true; }
                    else token.scope.forEach(f => this._writeScope.add(f));
                    break;
                case 'EVOLVE_TOPOLOGY': evo  = true; break;
                case 'ROUTE':           ro   = true; break;
                case 'INTERRUPT':       intr = true; break;
            }
        }

        // Re-assign to readonly fields (allowed in constructor)
        (this as any)._readAll   = re;
        (this as any)._writeAll  = we;
        (this as any).canEvolve  = evo;
        (this as any).canRoute   = ro;
        (this as any).canInterrupt = intr;
    }

    // ── State access ──────────────────────────────────────────────────────────

    /**
     * Produce a restricted proxy of DataState.
     * Accessing a denied field returns `undefined` and logs a warning —
     * it does NOT throw, preventing information leakage about denied fields.
     */
    restrictedReadView(state: Readonly<D>): Readonly<Partial<D>> {
        if (this._readAll) return state;

        return new Proxy(state, {
            get: (target, key) => {
                if (typeof key !== 'string') return (target as any)[key];
                if (!this._readScope.has(key)) {
                    console.warn(`[CapabilityGuard] E-Node read denied for state.${key}`);
                    return undefined;
                }
                return (target as any)[key];
            },
            set: (_target, key) => {
                throw new Error(
                    `[CapabilityGuard] Direct mutation of state.${String(key)} is forbidden. ` +
                    `Return a Partial<State> update instead.`
                );
            },
            ownKeys: (target) => {
                const all = Reflect.ownKeys(target) as string[];
                return this._readAll ? all : all.filter(k => this._readScope.has(k));
            },
            has: (_target, key) => {
                if (typeof key !== 'string') return false;
                return this._readAll ? true : this._readScope.has(key);
            },
        }) as Readonly<Partial<D>>;
    }

    /**
     * Validate a state update returned by an E-Node.
     * Removes fields not covered by WRITE_STATE tokens.
     * Returns the filtered update (never throws — silent filtering).
     */
    filterStateUpdate(update: Partial<D>): Partial<D> {
        if (this._writeAll) return update;

        const filtered: Partial<D> = {};
        for (const key of Object.keys(update) as Array<keyof D>) {
            if (this._writeScope.has(key as string)) {
                filtered[key] = update[key];
            } else {
                console.warn(
                    `[CapabilityGuard] E-Node write denied for state.${String(key)} — field stripped from update`
                );
            }
        }
        return filtered;
    }

    /**
     * Wrap ctx.evolve() with a permission check.
     * If the E-Node lacks EVOLVE_TOPOLOGY, the call is silently dropped.
     */
    guardedEvolve(
        delegate: (patch: GraphPatch, reason?: string) => void
    ): (patch: GraphPatch, reason?: string) => void {
        if (this.canEvolve) return delegate;
        return () => {
            throw new Error(
                '[CapabilityGuard] ctx.evolve() requires EVOLVE_TOPOLOGY capability token'
            );
        };
    }

    guardedInterrupt(delegate: (reason?: string) => void): (reason?: string) => void {
        if (this.canInterrupt) return delegate;
        return () => {
            throw new Error(
                '[CapabilityGuard] ctx.interrupt() requires INTERRUPT capability token'
            );
        };
    }
}
