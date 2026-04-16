import type {
    DataState,
    TopologyState,
    ExecutionState,
    GraphPatch,
    StateSnapshot,
    ExecStatus,
    EphemeralCodeEntry,
} from "../shared/index";

// ─────────────────────────────────────────────
// Internal helpers (zero deps)
// ─────────────────────────────────────────────

function uid(): string {
    // Combines timestamp + random — sufficient for execution IDs
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

function ts(): string {
    return new Date().toISOString();
}

function cloneTopology(t: TopologyState): TopologyState {
    return {
        version: t.version,
        startNode: t.startNode,
        nodes: { ...t.nodes },
        edges: t.edges.map(e => ({ ...e })),
    };
}

// ─────────────────────────────────────────────
// StateContainer
// ─────────────────────────────────────────────

/**
 * StateContainer — the single source of truth for an Evolutese graph execution.
 *
 * Holds three orthogonal slices:
 *  - `data`      — user domain data (JSON-serialisable)
 *  - `topology`  — the live graph structure (nodes + edges); mutated by EVOLVE_STRUCTURE
 *  - `execution` — runtime bookkeeping (completed nodes, ready set, etc.)
 *
 * The engine reads `container.topology` on EVERY tick — structural changes made by
 * an EVOLVE_STRUCTURE action are immediately visible in the next batch without
 * restarting the executor.
 *
 * All mutation methods are synchronous to guarantee atomicity in JS's single-threaded
 * event loop.
 */
export class StateContainer<D extends DataState = DataState> {

    private _data: D;
    private _topology: TopologyState;
    private _execution: ExecutionState;

    private constructor(data: D, topology: TopologyState, execution: ExecutionState) {
        this._data = data;
        this._topology = topology;
        this._execution = execution;
    }

    // ── Factory methods ───────────────────────────────────────────────────────

    static create<D extends DataState>(
        data: D,
        topology: Omit<TopologyState, 'version'>,
        executionId?: string
    ): StateContainer<D> {
        const fullTopology: TopologyState = { ...topology, version: 0 };
        const execution: ExecutionState = {
            executionId: executionId ?? uid(),
            status: 'idle',
            completedNodes: [],
            readyNodes: [],
            waitingCount: {},
            hasActiveArrival: {},
            iterations: 0,
        };
        return new StateContainer(data, fullTopology, execution);
    }

    static fromSnapshot<D extends DataState>(snapshot: StateSnapshot<D>): StateContainer<D> {
        return new StateContainer(
            snapshot.data,
            cloneTopology(snapshot.topology),
            { ...snapshot.execution }
        );
    }

    // ── Read API ──────────────────────────────────────────────────────────────

    get data(): Readonly<D> { return this._data; }
    get topology(): Readonly<TopologyState> { return this._topology; }
    get execution(): Readonly<ExecutionState> { return this._execution; }
    get executionId(): string { return this._execution.executionId; }

    // ── Data mutations ────────────────────────────────────────────────────────

    mergeData(update: Partial<D>, reducer?: (current: D, update: Partial<D>) => D): void {
        this._data = reducer
            ? reducer(this._data, update)
            : { ...this._data, ...update } as D;
    }

    // ── Topology mutations (called by EvolutionEngine) ────────────────────────

    /**
     * Apply a structural patch to the topology.
     * Runs synchronously — no intermediate observable state.
     *
     * Order of operations:
     *  1. Remove nodes (also removes their edges)
     *  2. Add nodes
     *  3. Remove specific edges
     *  4. Add edges
     *  5. Change start node
     *  6. Bump version
     */
    applyPatch(patch: GraphPatch): void {
        const t = this._topology;

        // Remove nodes (cascade to edges)
        if (patch.removeNodes?.length) {
            const toRemove = new Set(patch.removeNodes);
            for (const id of toRemove) delete t.nodes[id];
            t.edges = t.edges.filter(e => {
                if (toRemove.has(e.from)) return false;
                const targets = Array.isArray(e.to) ? e.to : [e.to];
                return !targets.some(tgt => toRemove.has(tgt));
            });
        }

        // Add nodes
        if (patch.addNodes?.length) {
            for (const node of patch.addNodes) {
                t.nodes[node.id] = { ...node };
            }
        }

        // Remove specific edges
        if (patch.removeEdges?.length) {
            const removeSet = new Set(patch.removeEdges.map(r => `${r.from}→${r.to}`));
            t.edges = t.edges.filter(e => {
                const targets = Array.isArray(e.to) ? e.to : [e.to];
                return !targets.some(tgt => removeSet.has(`${e.from}→${tgt}`));
            });
        }

        // Add edges
        if (patch.addEdges?.length) {
            for (const edge of patch.addEdges) {
                t.edges.push({ ...edge });
            }
        }

        // Change start node
        if (patch.setStartNode) {
            t.startNode = patch.setStartNode;
        }

        t.version++;
    }

    // ── Execution state mutations ─────────────────────────────────────────────

    setStatus(status: ExecStatus): void {
        this._execution.status = status;
        if (status === 'running' && !this._execution.startedAt) {
            this._execution.startedAt = ts();
        }
        if (status === 'completed' || status === 'interrupted' || status === 'error') {
            this._execution.completedAt = ts();
        }
    }

    setReadyNodes(nodes: string[]): void {
        this._execution.readyNodes = nodes;
    }

    markCompleted(nodeId: string): void {
        if (!this._execution.completedNodes.includes(nodeId)) {
            this._execution.completedNodes.push(nodeId);
        }
    }

    setWaiting(nodeId: string, count: number): void {
        this._execution.waitingCount[nodeId] = count;
    }

    decrementWaiting(nodeId: string): number {
        const current = this._execution.waitingCount[nodeId] ?? 0;
        const next = Math.max(0, current - 1);
        this._execution.waitingCount[nodeId] = next;
        return next;
    }

    markActiveArrival(nodeId: string): void {
        this._execution.hasActiveArrival[nodeId] = true;
    }

    resetArrival(nodeId: string): void {
        this._execution.hasActiveArrival[nodeId] = false;
    }

    removeFromCompleted(nodeId: string): void {
        this._execution.completedNodes = this._execution.completedNodes.filter(id => id !== nodeId);
    }

    setInterrupted(nodeId: string, reason?: string): void {
        this._execution.interrupted = { nodeId, reason };
    }

    setError(message: string): void {
        this._execution.error = message;
    }

    incrementIterations(): void {
        this._execution.iterations++;
    }

    setLastSyncedTopology(topology: TopologyState): void {
        this._execution.lastSyncedTopology = cloneTopology(topology);
    }

    /** Remove a node from all tracking structures after it is deleted from the graph */
    purgeFromTracking(nodeId: string): void {
        const exec = this._execution;
        exec.completedNodes = exec.completedNodes.filter(id => id !== nodeId);
        exec.readyNodes = exec.readyNodes.filter(id => id !== nodeId);
        delete exec.waitingCount[nodeId];
        delete exec.hasActiveArrival[nodeId];
    }

    /** Register a new node in tracking structures with its current in-degree */
    registerNewNode(nodeId: string, inDegree: number): void {
        if (nodeId === this._topology.startNode) return;
        const exec = this._execution;
        const alreadyTracked =
            exec.completedNodes.includes(nodeId) ||
            exec.readyNodes.includes(nodeId) ||
            nodeId in exec.waitingCount;
        if (!alreadyTracked) {
            exec.waitingCount[nodeId] = inDegree;
            exec.hasActiveArrival[nodeId] = false;
        }
    }

    // ── Snapshot (single-JSON checkpoint) ────────────────────────────────────

    /**
     * Produce a complete StateSnapshot.
     * @param ephemeralCode  Serialised ephemeral instructions from EphemeralRegistry.
     *                       Pass `registry.serializeEphemerals()` when checkpointing.
     *                       Defaults to `{}` when no E-Nodes are active.
     */
    snapshot(ephemeralCode: Record<string, EphemeralCodeEntry> = {}): StateSnapshot<D> {
        return {
            schemaVersion: '1',
            executionId: this._execution.executionId,
            timestamp: ts(),
            data: { ...this._data } as D,
            topology: cloneTopology(this._topology),
            execution: { ...this._execution },
            ephemeralCode,
        };
    }
}
