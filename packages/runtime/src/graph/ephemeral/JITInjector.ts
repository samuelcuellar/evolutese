import type {
    DataState,
    NodeDescriptor,
    EdgeDescriptor,
    GraphPatch,
    CapabilityToken,
} from "../../shared/index";
import type { StateContainer } from "../StateContainer";
import type { Instruction } from "../types";
import type { EphemeralRegistry } from "./EphemeralRegistry";

// ─────────────────────────────────────────────
// JIT injection types
// ─────────────────────────────────────────────

/**
 * Definition of the ephemeral node to inject.
 * Provide either `source` (code injection) or `execute` (function injection).
 */
export type EphemeralNodeDefinition<D extends DataState = DataState> = {
    /** Auto-generated if omitted */
    id?: string;
    type?: NodeDescriptor['type'];
    capabilities?: CapabilityToken[];
    meta?: Record<string, unknown>;
} & (
    | { source: string; execute?: never }
    | { execute: Instruction<D>; source?: never }
);

/**
 * Describes WHERE to insert the ephemeral node.
 *
 * `between`: split an existing edge A→B into A→E→B
 * `after`:   insert E after node A, inheriting all of A's outgoing edges
 */
export type InjectionEdgeLogic =
    | {
          /** Existing edge to split — E-Node is inserted in the middle */
          between: { from: string; to: string };
          /** Optional condition key for the inbound edge (A→E) */
          inboundCondition?: string;
      }
    | {
          /** Insert E-Node after this existing node, stealing its outgoing edges */
          after: string;
          /** Optional condition key for the inbound edge (after→E) */
          inboundCondition?: string;
      };

// ─────────────────────────────────────────────
// JITInjector
// ─────────────────────────────────────────────

/**
 * JITInjector — Just-In-Time ephemeral node insertion.
 *
 * Inserts a temporary node into the live graph mid-execution by:
 *  1. Registering the instruction in the EphemeralRegistry.
 *  2. Computing the minimal topology patch (edge re-wiring).
 *  3. Applying it atomically via StateContainer.applyPatch().
 *
 * The engine picks up the change in the NEXT batch — zero downtime.
 * When the injected node completes, it is auto-purged (isEphemeral: true).
 *
 * All topology operations are O(1) node lookup + O(edges) edge scan.
 *
 * ```ts
 * const injector = new JITInjector(registry, container);
 *
 * // Insert "discountCalc" between "cart" and "checkout"
 * const nodeId = injector.injectTemporaryStep(
 *   { source: `return { discount: ctx.state.total * 0.1 };`,
 *     capabilities: [Capability.read('total'), Capability.write('discount')] },
 *   { between: { from: 'cart', to: 'checkout' } }
 * );
 * ```
 */
export class JITInjector<D extends DataState = DataState> {

    constructor(
        private readonly registry: EphemeralRegistry<D>,
        private readonly container: StateContainer<D>
    ) { }

    /**
     * Inject a temporary ephemeral step into the live graph.
     *
     * @returns The ID of the newly injected node.
     * @throws  If the referenced edge/node does not exist in the current topology.
     */
    injectTemporaryStep(
        definition: EphemeralNodeDefinition<D>,
        edgeLogic: InjectionEdgeLogic
    ): string {
        const nodeId = definition.id ?? `e_${uid()}`;
        const capabilities = definition.capabilities ?? [];

        // ── 1. Register instruction ───────────────────────────────────────────
        if (definition.source !== undefined) {
            this.registry.registerFromSource(nodeId, definition.source, capabilities);
        } else if (definition.execute !== undefined) {
            this.registry.registerEphemeral(nodeId, definition.execute, capabilities);
        } else {
            throw new Error('[JITInjector] definition must provide either source or execute');
        }

        // ── 2. Build topology patch ───────────────────────────────────────────
        const patch = this._buildPatch(nodeId, definition, edgeLogic, capabilities);

        // ── 3. Apply atomically ───────────────────────────────────────────────
        this.container.applyPatch(patch);

        return nodeId;
    }

    // ── Private ───────────────────────────────────────────────────────────────

    private _buildPatch(
        nodeId: string,
        definition: EphemeralNodeDefinition<D>,
        logic: InjectionEdgeLogic,
        capabilities: CapabilityToken[]
    ): GraphPatch {
        const topology = this.container.topology;

        const newNode: NodeDescriptor = {
            id: nodeId,
            instruction: nodeId,       // registry key === node ID for E-Nodes
            type: definition.type ?? 'action',
            isEphemeral: true,
            capabilities,
            meta: definition.meta,
        };

        if ('between' in logic) {
            const { between, inboundCondition } = logic;
            const { from, to } = between;
            this._assertEdgeExists(from, to, topology.edges);

            const inbound: EdgeDescriptor = inboundCondition
                ? { from, to: nodeId, condition: inboundCondition }
                : { from, to: nodeId };

            return {
                addNodes:    [newNode],
                removeEdges: [{ from, to }],
                addEdges:    [inbound, { from: nodeId, to }],
            };
        }

        // 'after' mode: steal all outgoing edges from `after` node
        const { after, inboundCondition } = logic;
        if (!topology.nodes[after]) {
            throw new Error(`[JITInjector] Source node '${after}' does not exist in topology`);
        }

        const outgoingEdges: EdgeDescriptor[] = topology.edges.filter(e => e.from === after);
        if (outgoingEdges.length === 0) {
            // No existing outgoing edges — just wire after→E with GRAPH_END terminal
            const inbound: EdgeDescriptor = inboundCondition
                ? { from: after, to: nodeId, condition: inboundCondition }
                : { from: after, to: nodeId };
            return { addNodes: [newNode], addEdges: [inbound] };
        }

        const removeEdges = outgoingEdges.map(e => ({
            from: e.from,
            to: Array.isArray(e.to) ? e.to[0] : e.to,
        }));

        const inbound: EdgeDescriptor = inboundCondition
            ? { from: after, to: nodeId, condition: inboundCondition }
            : { from: after, to: nodeId };

        const outbound: EdgeDescriptor[] = outgoingEdges.map(e => ({
            from: nodeId,
            to: e.to,
            condition: e.condition,
        }));

        return {
            addNodes:    [newNode],
            removeEdges,
            addEdges:    [inbound, ...outbound],
        };
    }

    private _assertEdgeExists(
        from: string,
        to: string,
        edges: EdgeDescriptor[]
    ): void {
        const exists = edges.some(e => {
            if (e.from !== from) return false;
            const targets = Array.isArray(e.to) ? e.to : [e.to];
            return targets.includes(to);
        });
        if (!exists) {
            throw new Error(
                `[JITInjector] Edge '${from}→${to}' does not exist in the current topology. ` +
                `Cannot inject between non-existent edge.`
            );
        }
    }
}

// ─────────────────────────────────────────────
// Internal uid (no deps)
// ─────────────────────────────────────────────

function uid(): string {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
