/**
 * Evolutese Graph Types — Data-as-Code + Ephemeral Node Architecture
 */

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

export const GRAPH_END = '__END__' as const;

// ─────────────────────────────────────────────
// Capability Tokens
// ─────────────────────────────────────────────

/**
 * A Capability Token defines exactly what an Ephemeral Node is allowed to do.
 * E-Nodes that lack the required token have the operation silently denied or
 * throw at execution time — they cannot escape their declared capability set.
 */
export interface CapabilityToken {
    type:
        | 'READ_STATE'       // read specific (or all) state fields
        | 'WRITE_STATE'      // return state updates for specific (or all) fields
        | 'EVOLVE_TOPOLOGY'  // call ctx.evolve()
        | 'ROUTE'            // call ctx.route()
        | 'INTERRUPT';       // call ctx.interrupt()
    /**
     * For READ_STATE / WRITE_STATE: the list of state field names accessible.
     * Omitting `scope` (or passing an empty array) means ALL fields are permitted.
     */
    scope?: string[];
}

/** Convenience builders — pure data factories, no logic */
export const Capability = {
    readAll:    (): CapabilityToken => ({ type: 'READ_STATE' }),
    read:       (...fields: string[]): CapabilityToken => ({ type: 'READ_STATE',  scope: fields }),
    writeAll:   (): CapabilityToken => ({ type: 'WRITE_STATE' }),
    write:      (...fields: string[]): CapabilityToken => ({ type: 'WRITE_STATE', scope: fields }),
    evolve:     (): CapabilityToken => ({ type: 'EVOLVE_TOPOLOGY' }),
    route:      (): CapabilityToken => ({ type: 'ROUTE' }),
    interrupt:  (): CapabilityToken => ({ type: 'INTERRUPT' }),
} as const;

// ─────────────────────────────────────────────
// Topology  (the graph as serialisable data)
// ─────────────────────────────────────────────

/**
 * A node descriptor — pure data, no executable code.
 * `instruction` is a key into the runtime's InstructionRegistry.
 */
export interface NodeDescriptor {
    id: string;
    instruction: string;
    type?: 'action' | 'router' | 'interrupt';
    meta?: Record<string, unknown>;
    /**
     * When true: the GraphExecutor automatically purges this node from the
     * topology and from the InstructionRegistry the moment it completes.
     * No manual cleanup required.
     */
    isEphemeral?: boolean;
    /**
     * Capability tokens granted to this node.
     * Only relevant when the instruction is loaded from source code (code injection).
     * Enforced by the SandboxedExecutor — the node cannot exceed its declared capabilities.
     */
    capabilities?: CapabilityToken[];
}

export interface EdgeDescriptor {
    from: string;
    to: string | string[];
    /** Key into the runtime's ConditionMap */
    condition?: string;
}

export interface TopologyState {
    version: number;
    startNode: string;
    nodes: Record<string, NodeDescriptor>;
    edges: EdgeDescriptor[];
}

// ─────────────────────────────────────────────
// Data + execution state
// ─────────────────────────────────────────────

export type DataState = Record<string, unknown>;

export type ExecStatus = 'idle' | 'running' | 'interrupted' | 'completed' | 'error';

export interface ExecutionState {
    executionId: string;
    status: ExecStatus;
    completedNodes: string[];
    readyNodes: string[];
    waitingCount: Record<string, number>;
    hasActiveArrival: Record<string, boolean>;
    iterations: number;
    interrupted?: { nodeId: string; reason?: string };
    error?: string;
    startedAt?: string;
    completedAt?: string;
    lastSyncedTopology?: TopologyState;
}

// ─────────────────────────────────────────────
// Self-mutation  (EVOLVE_STRUCTURE)
// ─────────────────────────────────────────────

export interface GraphPatch {
    addNodes?: NodeDescriptor[];
    removeNodes?: string[];
    addEdges?: EdgeDescriptor[];
    removeEdges?: Array<{ from: string; to: string }>;
    setStartNode?: string;
}

export interface EvolveAction {
    type: 'EVOLVE_STRUCTURE';
    sourceNode: string;
    patch: GraphPatch;
    reason?: string;
}

// ─────────────────────────────────────────────
// Ephemeral node code entry  (for checkpointing)
// ─────────────────────────────────────────────

/**
 * Serialised representation of an ephemeral instruction.
 * Stored in StateSnapshot so that interrupted runs with active E-Nodes
 * can be fully re-hydrated on resume — including their injected code.
 */
export interface EphemeralCodeEntry {
    /** Key used in the InstructionRegistry — typically the node ID */
    instructionKey: string;
    /** The raw function body string (as passed to registerFromSource) */
    source: string;
    capabilities: CapabilityToken[];
}

// ─────────────────────────────────────────────
// Checkpoint  (single-JSON serialisation)
// ─────────────────────────────────────────────

export interface StateSnapshot<D extends DataState = DataState> {
    readonly schemaVersion: '1';
    readonly executionId: string;
    readonly timestamp: string;
    readonly data: D;
    readonly topology: TopologyState;
    readonly execution: ExecutionState;
    /**
     * Serialised code of all ephemeral instructions that were active at
     * checkpoint time.  The runtime re-hydrates these on resume so that
     * E-Nodes still pending execution are reconstructed from source.
     */
    readonly ephemeralCode: Record<string, EphemeralCodeEntry>;
}

// ─────────────────────────────────────────────
// Checkpointer interface
// ─────────────────────────────────────────────

export interface ICheckpointer<D extends DataState = DataState> {
    save(snapshot: StateSnapshot<D>): Promise<void>;
    load(executionId: string): Promise<StateSnapshot<D> | null>;
    delete(executionId: string): Promise<void>;
    list(graphId?: string): Promise<StateSnapshot<D>[]>;
}

// ─────────────────────────────────────────────
// Cloud sync
// ─────────────────────────────────────────────

export interface TopologyDiff {
    versionFrom: number;
    versionTo: number;
    addedNodes: NodeDescriptor[];
    removedNodeIds: string[];
    addedEdges: EdgeDescriptor[];
    removedEdges: Array<{ from: string; to: string | string[] }>;
    startNodeChanged?: string;
}

export interface SyncResult {
    synced: boolean;
    diff: TopologyDiff;
    serverVersion?: number;
    error?: string;
}

// ─────────────────────────────────────────────
// Streaming events
// ─────────────────────────────────────────────

export type GraphEventType =
    | 'NODE_START'
    | 'NODE_COMPLETE'
    | 'NODE_ERROR'
    | 'NODE_SKIPPED'
    | 'NODE_EPHEMERAL_PURGED'
    | 'BATCH_START'
    | 'BATCH_COMPLETE'
    | 'EVOLVE_APPLIED'
    | 'INTERRUPT'
    | 'RESUME'
    | 'CHECKPOINT_SAVED'
    | 'SYNC_COMPLETE'
    | 'GRAPH_COMPLETE'
    | 'GRAPH_ERROR';

export interface GraphEvent {
    type: GraphEventType;
    executionId: string;
    nodeId?: string;
    data?: unknown;
    timestamp: string;
}
