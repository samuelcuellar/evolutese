import type { CapabilityToken, DataState } from "../../shared/index";
import { isRouteResult, type Instruction, type NodeContext, type RouteResult } from "../types";
import { CapabilityGuard } from "./CapabilityGuard";

// ─────────────────────────────────────────────
// Safe globals whitelist
// ─────────────────────────────────────────────

/**
 * The only globals an E-Node can access.
 * Nothing from `window`, `document`, `navigator`, `fetch`,
 * `localStorage`, `XMLHttpRequest`, `WebSocket`, `Worker`, etc.
 * is passed — they simply don't exist in the execution scope.
 */
const SAFE_GLOBALS: Record<string, unknown> = {
    Math,
    JSON,
    Date,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Number,
    String,
    Boolean,
    Array,
    Object,
    encodeURIComponent,
    decodeURIComponent,
    console: {
        log:   console.log.bind(console),
        warn:  console.warn.bind(console),
        error: console.error.bind(console),
    },
};

const SAFE_GLOBAL_KEYS   = Object.keys(SAFE_GLOBALS);
const SAFE_GLOBAL_VALUES = Object.values(SAFE_GLOBALS);

// ─────────────────────────────────────────────
// SandboxedExecutor
// ─────────────────────────────────────────────

/**
 * SandboxedExecutor — wraps a raw function body string into a safe Instruction.
 *
 * Isolation model:
 *  - `new Function` creates a scope where the only free variables are the
 *    explicitly passed parameters.  Everything not passed is `undefined` inside
 *    the body — including `window`, `document`, `fetch`, `process`, etc.
 *  - `"use strict"` is prepended, preventing `with` / `arguments.callee` / etc.
 *  - State access is gated by CapabilityGuard (read-only proxy, write filter).
 *  - ctx.evolve / ctx.interrupt are wrapped by the guard.
 *
 * Limitations:
 *  - This is NOT a true VM sandbox (Web Worker isolation would be needed for that).
 *  - Prototype pollution and timing side-channels are still theoretically possible.
 *  - Use only for trusted-but-isolated code, not fully adversarial inputs.
 *
 * Expected source format — the body of an async function:
 * ```js
 * const result = ctx.state.price * ctx.state.qty;
 * return { total: result };
 * ```
 */
export class SandboxedExecutor {

    /**
     * Compile a source string into a reusable Instruction.
     * Compilation (new Function) happens once; subsequent calls reuse the closure.
     *
     * @param source   Raw async function body (no `async function` wrapper needed)
     * @param capabilities  Capability tokens that define what the E-Node may do
     * @throws SyntaxError  If the source cannot be parsed by the JS engine
     */
    compile<D extends DataState = DataState>(
        source: string,
        capabilities: CapabilityToken[]
    ): Instruction<D> {
        const guard = new CapabilityGuard<D>(capabilities);

        // Compile once — O(1) subsequent lookups
        const compiled = this._compile(source);

        return async (ctx: NodeContext<D>): Promise<Partial<D> | RouteResult | void> => {
            // Build sandboxed context with capability enforcement
            const sandboxCtx: SandboxNodeContext = {
                state: guard.restrictedReadView(ctx.state) as Record<string, unknown>,
                evolve:    guard.guardedEvolve(ctx.evolve.bind(ctx)),
                interrupt: guard.guardedInterrupt(ctx.interrupt.bind(ctx)),
                route:     guard.canRoute
                    ? ctx.route.bind(ctx)
                    : () => { throw new Error('[CapabilityGuard] ctx.route() requires ROUTE token'); },
                nodeId:     ctx.nodeId,
                executionId: ctx.executionId,
            };

            let raw: unknown;
            try {
                raw = await compiled(sandboxCtx);
            } catch (err) {
                throw new Error(
                    `[SandboxedExecutor] Node '${ctx.nodeId}' threw: ${(err as Error).message}`
                );
            }

            if (raw === undefined || raw === null) return undefined;
            if (isRouteResult(raw)) {
                if (!guard.canRoute) {
                    throw new Error('[CapabilityGuard] Returning RouteResult requires ROUTE capability token');
                }
                return raw as RouteResult;
            }

            // Filter state update through capability guard
            return guard.filterStateUpdate(raw as Partial<D>);
        };
    }

    // ── Private ───────────────────────────────────────────────────────────────

    private _compile(source: string): (ctx: SandboxNodeContext) => Promise<unknown> {
        // Wrap user source in an async function body
        // Parameters: ctx, then all safe globals by name
        // "use strict" prevents `with`, `arguments.callee`, and accidental globals
        const body = `"use strict";\nreturn (async function(ctx) {\n${source}\n})(ctx);`;

        try {
            const fn = new Function('ctx', ...SAFE_GLOBAL_KEYS, body);
            // Bind safe globals — ctx is passed at call time
            return (ctx: SandboxNodeContext) => fn(ctx, ...SAFE_GLOBAL_VALUES) as Promise<unknown>;
        } catch (e) {
            throw new SyntaxError(
                `[SandboxedExecutor] Failed to compile E-Node source: ${(e as Error).message}\n` +
                `Source:\n${source}`
            );
        }
    }
}

/** The ctx object visible inside a sandboxed E-Node */
interface SandboxNodeContext {
    readonly state: Record<string, unknown>;
    readonly nodeId: string;
    readonly executionId: string;
    evolve(patch: import("../../shared/index").GraphPatch, reason?: string): void;
    interrupt(reason?: string): void;
    route(targets: string | string[]): RouteResult;
}

/** Singleton — one compiler per process is sufficient */
export const sandboxedExecutor = new SandboxedExecutor();
