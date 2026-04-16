import type {
    DataState,
    GraphPatch,
    GraphEvent,
    ExecStatus,
    StateSnapshot,
    ICheckpointer,
} from "../shared/index";

// ─────────────────────────────────────────────
// Instruction system
// ─────────────────────────────────────────────

/**
 * Return this from a node to override edge routing imperatively.
 * Instead of evaluating outgoing edge conditions, the engine routes
 * only to the specified targets.
 */
export interface RouteResult {
    __route__: string | string[];
}

export function route(targets: string | string[]): RouteResult {
    return { __route__: targets };
}

export function isRouteResult(v: unknown): v is RouteResult {
    return v !== null && typeof v === 'object' && '__route__' in (v as object);
}

/**
 * Context injected into every instruction.
 *
 * - `state`    — read-only snapshot of the current DataState
 * - `evolve()` — queue a structural graph mutation (applied atomically after the batch)
 * - `interrupt()` — pause execution and save checkpoint
 * - `route()`  — shorthand to create a RouteResult
 */
export interface NodeContext<D extends DataState = DataState> {
    readonly executionId: string;
    readonly nodeId: string;
    /** Read-only view of the current domain data */
    readonly state: Readonly<D>;
    /** Queue an atomic topology mutation.  Effective in the next batch. */
    evolve(patch: GraphPatch, reason?: string): void;
    /** Pause execution; saves full checkpoint (data + topology). */
    interrupt(reason?: string): void;
    /** Shorthand for returning a RouteResult */
    route(targets: string | string[]): RouteResult;
}

/**
 * An instruction — the executable side of a node.
 *
 * Registered in InstructionMap under a string key; referenced from NodeDescriptor.instruction.
 * Can return:
 *  - `Partial<D>`   — merged into DataState via reducer
 *  - `RouteResult`  — overrides edge routing
 *  - `void`         — no data change
 */
export type Instruction<D extends DataState = DataState> =
    (ctx: NodeContext<D>) => Promise<Partial<D> | RouteResult | void>;

/**
 * Map of instruction key → function.
 * Passed to GraphExecutor at construction; never serialised.
 */
export type InstructionMap<D extends DataState = DataState> = Readonly<Record<string, Instruction<D>>>;

/**
 * Map of condition key → function.
 * Keys must match the `condition` field in EdgeDescriptor.
 */
export type ConditionFn<D extends DataState = DataState> = (data: Readonly<D>) => boolean;
export type ConditionMap<D extends DataState = DataState> = Readonly<Record<string, ConditionFn<D>>>;

// ─────────────────────────────────────────────
// Run options & result
// ─────────────────────────────────────────────

export interface RunOptions<D extends DataState = DataState> {
    /** Override the execution ID (useful for idempotent replays) */
    executionId?: string;
    checkpointer?: ICheckpointer<D>;
    onEvent?: (event: GraphEvent) => void;
    /**
     * Hard cap on total node executions (sum across all batches, counts cycles).
     * Default: 100.
     */
    maxIterations?: number;
    metadata?: Record<string, unknown>;
}

export interface ExecutionResult<D extends DataState = DataState> {
    executionId: string;
    data: D;
    status: ExecStatus;
    completedNodes: string[];
    iterations: number;
    interrupted?: { nodeId: string; reason?: string };
    error?: Error;
    /** Produce a StateSnapshot of the final execution state */
    snapshot(): StateSnapshot<D>;
}
