import {
    GRAPH_END,
    type DataState,
    type TopologyState,
    type NodeDescriptor,
    type EdgeDescriptor,
    type EvolveAction,
    type TopologyDiff,
} from "../shared/index";
import type { StateContainer } from "./StateContainer";
import type { InstructionMap, ConditionMap } from "./types";
import type { EphemeralRegistry } from "./ephemeral/EphemeralRegistry";

type InstructionSource<D extends DataState> = InstructionMap<D> | EphemeralRegistry<D>;

// ─────────────────────────────────────────────────────────────────────────────
// EvolutionEngine
// ─────────────────────────────────────────────────────────────────────────────

/**
 * EvolutionEngine — owns three responsibilities:
 *
 * 1. **Atomic mutation**: apply a queue of `EvolveAction`s to the StateContainer
 *    synchronously between batches.
 *
 * 2. **Structural validation**: verify graph integrity before each batch.
 *    Throws immediately on hard errors so the executor surfaces them clearly.
 *
 * 3. **Topology diff**: compute the minimal diff between two TopologyState
 *    snapshots.  Used by CloudBridge.syncWithCloud().
 *
 * All operations are pure functions of their inputs or synchronous mutations —
 * no async, no I/O, no external dependencies.
 */
export class EvolutionEngine<D extends DataState = DataState> {

    constructor(
        private readonly instructions: InstructionSource<D>,
        private readonly conditions: ConditionMap<D>
    ) { }

    // ── 1. Atomic mutation ────────────────────────────────────────────────────

    /**
     * Apply a batch of EvolveActions to the container's topology.
     *
     * Actions are applied in emission order.  Each action triggers:
     *  - `StateContainer.applyPatch()` — atomic, synchronous topology mutation
     *  - Reconciliation of execution tracking (purge removed nodes, register new ones)
     */
    applyActions(container: StateContainer<D>, actions: EvolveAction[]): void {
        if (actions.length === 0) return;

        for (const action of actions) {
            container.applyPatch(action.patch);
        }

        // Reconcile tracking state with the new topology
        this._reconcile(container);
    }

    // ── 2. Structural validation ──────────────────────────────────────────────

    /**
     * Validates graph structure.  Call before every batch execution.
     * Throws with a descriptive message on any hard error.
     */
    assertValid(container: StateContainer<D>): void {
        const errors = this._validate(container);
        if (errors.length > 0) {
            throw new Error(
                `[EvolutionEngine] Invalid graph topology (execution: ${container.executionId}):\n` +
                errors.map(e => `  • ${e}`).join('\n')
            );
        }
    }

    private _validate(container: StateContainer<D>): string[] {
        const errors: string[] = [];
        const { topology } = container;
        const nodeIds = new Set(Object.keys(topology.nodes));

        // Start node must exist
        if (!nodeIds.has(topology.startNode)) {
            errors.push(`Start node '${topology.startNode}' does not exist`);
        }

        for (const edge of topology.edges) {
            // Source must exist
            if (!nodeIds.has(edge.from)) {
                errors.push(`Edge source '${edge.from}' does not exist`);
            }
            // Targets must exist (or be GRAPH_END)
            const targets = Array.isArray(edge.to) ? edge.to : [edge.to];
            for (const t of targets) {
                if (t !== GRAPH_END && !nodeIds.has(t)) {
                    errors.push(`Edge target '${t}' (from '${edge.from}') does not exist`);
                }
            }
            // Condition key must be registered
            if (edge.condition && !(edge.condition in this.conditions)) {
                errors.push(
                    `Edge '${edge.from}→${targets.join(',')}' references unregistered condition '${edge.condition}'`
                );
            }
        }

        // All node instructions must be registered
        // EphemeralRegistry exposes .has(); plain InstructionMap uses `in`
        const hasInstruction = (key: string): boolean =>
            'has' in this.instructions
                ? (this.instructions as EphemeralRegistry<D>).has(key)
                : key in (this.instructions as InstructionMap<D>);

        for (const [id, node] of Object.entries(topology.nodes)) {
            if (node.type !== 'interrupt' && !hasInstruction(node.instruction)) {
                errors.push(`Node '${id}' references unregistered instruction '${node.instruction}'`);
            }
        }

        return errors;
    }

    // ── 3. Topology diff ──────────────────────────────────────────────────────

    /**
     * Compute the minimal structural diff between two topology snapshots.
     * Only structural elements are compared (conditions/functions are ignored).
     */
    diff(before: TopologyState, after: TopologyState): TopologyDiff {
        const beforeIds = new Set(Object.keys(before.nodes));
        const afterIds = new Set(Object.keys(after.nodes));

        const addedNodes: NodeDescriptor[] = [];
        const removedNodeIds: string[] = [];

        for (const id of afterIds) {
            if (!beforeIds.has(id)) addedNodes.push(after.nodes[id]);
        }
        for (const id of beforeIds) {
            if (!afterIds.has(id)) removedNodeIds.push(id);
        }

        const beforeEdgeKeys = new Set(before.edges.map(edgeKey));
        const afterEdgeKeys = new Set(after.edges.map(edgeKey));

        const addedEdges: EdgeDescriptor[] = after.edges.filter(
            e => !beforeEdgeKeys.has(edgeKey(e))
        );
        const removedEdges = before.edges
            .filter(e => !afterEdgeKeys.has(edgeKey(e)))
            .map(e => ({ from: e.from, to: e.to }));

        return {
            versionFrom: before.version,
            versionTo: after.version,
            addedNodes,
            removedNodeIds,
            addedEdges,
            removedEdges,
            startNodeChanged: before.startNode !== after.startNode ? after.startNode : undefined,
        };
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /**
     * After topology mutations: purge removed nodes from execution tracking,
     * and register new nodes with their current in-degree.
     */
    private _reconcile(container: StateContainer<D>): void {
        const { topology, execution } = container;
        const currentIds = new Set(Object.keys(topology.nodes));

        // All currently tracked node IDs
        const tracked = new Set([
            ...execution.completedNodes,
            ...execution.readyNodes,
            ...Object.keys(execution.waitingCount),
        ]);

        // Purge nodes that no longer exist
        for (const nodeId of tracked) {
            if (!currentIds.has(nodeId)) {
                container.purgeFromTracking(nodeId);
            }
        }

        // Register newly added nodes (not yet tracked)
        const inDegree = computeInDegree(topology);
        for (const [nodeId, deg] of inDegree) {
            container.registerNewNode(nodeId, deg);
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Module-level helpers (exported for use in GraphExecutor)
// ─────────────────────────────────────────────────────────────────────────────

/** Build outgoing-edge lookup: nodeId → edges from that node */
export function buildOutEdgeMap(topology: TopologyState): Map<string, EdgeDescriptor[]> {
    const map = new Map<string, EdgeDescriptor[]>();
    for (const nodeId of Object.keys(topology.nodes)) map.set(nodeId, []);
    for (const edge of topology.edges) {
        const list = map.get(edge.from);
        if (list) list.push(edge);
    }
    return map;
}

/** Compute static in-degree for every node (count of incoming edges) */
export function computeInDegree(topology: TopologyState): Map<string, number> {
    const deg = new Map<string, number>();
    for (const id of Object.keys(topology.nodes)) deg.set(id, 0);
    for (const edge of topology.edges) {
        const targets = Array.isArray(edge.to) ? edge.to : [edge.to];
        for (const t of targets) {
            if (t !== GRAPH_END && deg.has(t)) {
                deg.set(t, (deg.get(t) ?? 0) + 1);
            }
        }
    }
    return deg;
}

/** Canonical string key for an edge (from + to, no condition) */
export function edgeKey(e: EdgeDescriptor): string {
    const to = Array.isArray(e.to) ? e.to.join(',') : e.to;
    return `${e.from}→${to}`;
}
