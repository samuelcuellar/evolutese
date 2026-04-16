import { GRAPH_END, logger, type DataState, type EvolveAction, type GraphEvent } from "../shared/index";
import { StateContainer } from "./StateContainer";
import { EvolutionEngine, buildOutEdgeMap, computeInDegree } from "./EvolutionEngine";
import {
    isRouteResult,
    route as makeRoute,
    type InstructionMap as _StaticMap,
    type ConditionMap,
    type RunOptions,
    type ExecutionResult,
    type NodeContext,
    type RouteResult,
} from "./types";
import { EphemeralRegistry } from "./ephemeral/EphemeralRegistry";

// Convenience alias so callers can still pass a plain InstructionMap
type InstructionMapLike<D extends DataState> = _StaticMap<D> | EphemeralRegistry<D>;

function ts(): string { return new Date().toISOString(); }

// ─────────────────────────────────────────────────────────────────────────────
// GraphExecutor
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GraphExecutor — Evolutese graph execution engine with Ephemeral Node support.
 *
 * Accepts either a plain `InstructionMap` (backward-compatible) or an
 * `EphemeralRegistry` (full feature set including code injection and JIT).
 *
 * Ephemeral lifecycle (added over the base engine):
 *  - After a node completes, the executor checks `registry.isEphemeral(instructionKey)`.
 *  - If true: queues an automatic `EVOLVE_STRUCTURE { removeNodes: [nodeId] }`.
 *  - Calls `registry.purge(instructionKey)` to drop the instruction.
 *  - Emits `NODE_EPHEMERAL_PURGED` event.
 *  - The node vanishes from topology and registry before the next batch.
 *
 * Checkpointing (with ephemeral code):
 *  - `_checkpoint()` calls `registry.serializeEphemerals()` and passes the
 *    result to `container.snapshot(ephemeralCode)`.
 *  - On resume, callers should call `registry.hydrateFromSnapshot(snapshot.ephemeralCode)`
 *    before invoking `executor.resume()`.
 */
export class GraphExecutor<D extends DataState = DataState> {

    /** Always an EphemeralRegistry — plain maps are wrapped on construction */
    readonly registry: EphemeralRegistry<D>;
    private readonly evolution: EvolutionEngine<D>;

    constructor(
        instructions: InstructionMapLike<D>,
        private readonly conditions: ConditionMap<D> = {}
    ) {
        this.registry  = instructions instanceof EphemeralRegistry
            ? instructions
            : new EphemeralRegistry(instructions as _StaticMap<D>);
        this.evolution = new EvolutionEngine(this.registry, conditions);
    }

    // ── Start new execution ───────────────────────────────────────────────────

    async execute(
        container: StateContainer<D>,
        options: RunOptions<D> = {}
    ): Promise<ExecutionResult<D>> {
        container.setStatus('running');
        logger.debug(`[GraphExecutor] Starting execution`, { executionId: container.executionId, nodes: Object.keys(container.topology.nodes).length });

        const { startNode } = container.topology;
        const inDegree = computeInDegree(container.topology);

        for (const [nodeId, deg] of inDegree) {
            if (nodeId !== startNode) container.setWaiting(nodeId, deg);
        }
        container.setReadyNodes([startNode]);

        return this._loop(container, options);
    }

    // ── Resume interrupted execution ──────────────────────────────────────────

    /**
     * Resume from a paused execution.
     *
     * If the snapshot contains `ephemeralCode`, you should re-hydrate BEFORE
     * calling resume:
     * ```ts
     * const snapshot = await checkpointer.load(executionId);
     * registry.hydrateFromSnapshot(snapshot.ephemeralCode);
     * const container = StateContainer.fromSnapshot(snapshot);
     * await executor.resume(container, resumeData, options);
     * ```
     */
    async resume(
        container: StateContainer<D>,
        resumeData: Partial<D> | undefined,
        options: RunOptions<D>
    ): Promise<ExecutionResult<D>> {
        if (resumeData) container.mergeData(resumeData);
        container.setStatus('running');

        options.onEvent?.({
            type: 'RESUME',
            executionId: container.executionId,
            nodeId: container.execution.interrupted?.nodeId,
            timestamp: ts(),
        });

        return this._loop(container, options);
    }

    // ── Core loop ─────────────────────────────────────────────────────────────

    private async _loop(
        container: StateContainer<D>,
        options: RunOptions<D>
    ): Promise<ExecutionResult<D>> {
        const { checkpointer, onEvent, maxIterations = 100 } = options;
        const emit = (e: GraphEvent) => onEvent?.(e);
        const execId = container.executionId;

        while (container.execution.readyNodes.length > 0) {
            if (container.execution.iterations >= maxIterations) {
                const msg =
                    `[GraphExecutor] Max iterations (${maxIterations}) reached. ` +
                    `Ready: [${container.execution.readyNodes.join(', ')}].`;
                container.setStatus('error');
                container.setError(msg);
                emit({ type: 'GRAPH_ERROR', executionId: execId, data: { message: msg }, timestamp: ts() });
                return this._buildResult(container, new Error(msg));
            }

            // ── Validate live topology ─────────────────────────────────────
            this.evolution.assertValid(container);

            const batch = [...container.execution.readyNodes];
            container.setReadyNodes([]);

            emit({ type: 'BATCH_START', executionId: execId, data: { batch }, timestamp: ts() });

            // Snapshot topology and build edge map once per batch (stable reference)
            const outEdgeMap = buildOutEdgeMap(container.topology);
            const evolveQueue: EvolveAction[] = [];

            // ── Execute batch in parallel ──────────────────────────────────
            const batchResults = await Promise.allSettled(
                batch.map(nodeId => this._runNode(nodeId, container, evolveQueue, emit))
            );

            // ── Process results ────────────────────────────────────────────
            const nextReadySet = new Set(container.execution.readyNodes);

            for (let i = 0; i < batch.length; i++) {
                const nodeId = batch[i];
                const result = batchResults[i];
                container.incrementIterations();

                if (result.status === 'rejected') {
                    const error = result.reason instanceof Error
                        ? result.reason : new Error(String(result.reason));
                    container.setStatus('error');
                    container.setError(error.message);
                    emit({ type: 'GRAPH_ERROR', executionId: execId, nodeId, data: { error: error.message }, timestamp: ts() });
                    return this._buildResult(container, error);
                }

                const { stateUpdate, interruptReason, routeOverride, instructionKey } = result.value;

                if (stateUpdate) container.mergeData(stateUpdate);
                container.markCompleted(nodeId);

                // ── Interrupt ──────────────────────────────────────────────
                if (interruptReason !== undefined) {
                    container.setInterrupted(nodeId, interruptReason);
                    container.setStatus('interrupted');
                    this.evolution.applyActions(container, evolveQueue);
                    emit({ type: 'INTERRUPT', executionId: execId, nodeId, data: { reason: interruptReason }, timestamp: ts() });
                    await this._checkpoint(container, checkpointer, emit);
                    return this._buildResult(container);
                }

                // ── Ephemeral auto-purge ───────────────────────────────────
                const descriptor = container.topology.nodes[nodeId];
                if (descriptor?.isEphemeral && this.registry.isEphemeral(instructionKey)) {
                    evolveQueue.push({
                        type: 'EVOLVE_STRUCTURE',
                        sourceNode: nodeId,
                        patch: { removeNodes: [nodeId] },
                        reason: `ephemeral node '${nodeId}' completed — auto-purge`,
                    });
                    this.registry.purge(instructionKey);
                    emit({ type: 'NODE_EPHEMERAL_PURGED', executionId: execId, nodeId, timestamp: ts() });
                }

                // ── Propagate edges (using pre-evolution topology snapshot) ──
                const outEdges = outEdgeMap.get(nodeId) ?? [];
                const currentData = container.data;

                if (routeOverride) {
                    const activeSet = new Set(
                        Array.isArray(routeOverride) ? routeOverride : [routeOverride]
                    );
                    const allTargets = new Set<string>();
                    for (const e of outEdges) {
                        const targets = Array.isArray(e.to) ? e.to : [e.to];
                        for (const t of targets) allTargets.add(t);
                    }
                    for (const target of allTargets) {
                        this._deliver(target, activeSet.has(target), container, nextReadySet);
                    }
                } else {
                    for (const edge of outEdges) {
                        const condFn = edge.condition ? this.conditions[edge.condition] : undefined;
                        const active = condFn ? condFn(currentData) : true;
                        const targets = Array.isArray(edge.to) ? edge.to : [edge.to];
                        for (const target of targets) {
                            this._deliver(target, active, container, nextReadySet);
                        }
                    }
                }
            }

            emit({ type: 'BATCH_COMPLETE', executionId: execId, data: { batch }, timestamp: ts() });

            // ── Apply topology mutations (AFTER routing, BEFORE next batch) ──
            if (evolveQueue.length > 0) {
                this.evolution.applyActions(container, evolveQueue);
                // Merge nextReadySet: add anything scheduled by reconciliation,
                // remove nodes that were just deleted
                for (const id of container.execution.readyNodes) nextReadySet.add(id);
                for (const id of nextReadySet) {
                    if (!container.topology.nodes[id]) nextReadySet.delete(id);
                }
            }

            container.setReadyNodes([...nextReadySet]);
            await this._checkpoint(container, checkpointer, emit);
        }

        container.setStatus('completed');
        logger.debug(`[GraphExecutor] Execution completed`, { executionId: execId, iterations: container.execution.iterations, completedNodes: container.execution.completedNodes.length });
        emit({ type: 'GRAPH_COMPLETE', executionId: execId, data: { iterations: container.execution.iterations }, timestamp: ts() });

        return this._buildResult(container);
    }

    // ── Edge delivery ─────────────────────────────────────────────────────────

    private _deliver(
        target: string,
        active: boolean,
        container: StateContainer<D>,
        nextReadySet: Set<string>
    ): void {
        if (target === GRAPH_END) return;

        if (active) container.markActiveArrival(target);

        const remaining = container.decrementWaiting(target);

        if (remaining === 0) {
            const hasActive = container.execution.hasActiveArrival[target] !== false;
            if (hasActive) {
                container.removeFromCompleted(target);
                container.resetArrival(target);
                nextReadySet.add(target);
            }
        }
    }

    // ── Single-node execution ─────────────────────────────────────────────────

    private async _runNode(
        nodeId: string,
        container: StateContainer<D>,
        evolveQueue: EvolveAction[],
        emit: (e: GraphEvent) => void
    ): Promise<{
        stateUpdate?: Partial<D>;
        interruptReason?: string;
        routeOverride?: string | string[];
        instructionKey: string;
    }> {
        const descriptor = container.topology.nodes[nodeId];
        if (!descriptor) {
            throw new Error(`[GraphExecutor] Node '${nodeId}' not found in topology`);
        }

        const instructionKey = descriptor.instruction;

        if (descriptor.type === 'interrupt') {
            emit({ type: 'NODE_START', executionId: container.executionId, nodeId, timestamp: ts() });
            return { interruptReason: `interrupt node '${nodeId}'`, instructionKey };
        }

        const instruction = this.registry.get(instructionKey);
        if (!instruction) {
            throw new Error(
                `[GraphExecutor] No instruction registered for key '${instructionKey}' (node '${nodeId}'). ` +
                `Register it via registry.register() or registry.registerFromSource().`
            );
        }

        let interruptReason: string | undefined;

        const ctx: NodeContext<D> = {
            executionId: container.executionId,
            nodeId,
            state: container.data,
            evolve: (patch, reason) => {
                evolveQueue.push({ type: 'EVOLVE_STRUCTURE', sourceNode: nodeId, patch, reason });
            },
            interrupt: (reason) => {
                interruptReason = reason ?? `interrupted at '${nodeId}'`;
            },
            route: makeRoute,
        };

        logger.debug(`[GraphExecutor] Node start`, { nodeId, executionId: container.executionId });
        emit({ type: 'NODE_START', executionId: container.executionId, nodeId, timestamp: ts() });

        let raw: Partial<D> | RouteResult | void;
        try {
            raw = await instruction(ctx);
        } catch (err) {
            logger.debug(`[GraphExecutor] Node error`, { nodeId, error: String(err) });
            emit({ type: 'NODE_ERROR', executionId: container.executionId, nodeId, data: { error: String(err) }, timestamp: ts() });
            throw err;
        }

        logger.debug(`[GraphExecutor] Node complete`, { nodeId });
        emit({ type: 'NODE_COMPLETE', executionId: container.executionId, nodeId, data: raw, timestamp: ts() });

        if (interruptReason !== undefined) return { interruptReason, instructionKey };
        if (isRouteResult(raw)) return { routeOverride: raw.__route__, instructionKey };
        return { stateUpdate: raw ?? undefined, instructionKey };
    }

    // ── Checkpoint ────────────────────────────────────────────────────────────

    private async _checkpoint(
        container: StateContainer<D>,
        checkpointer: RunOptions<D>['checkpointer'],
        emit: (e: GraphEvent) => void
    ): Promise<void> {
        if (!checkpointer) return;
        // Include serialised ephemeral code so resume can re-hydrate E-Nodes
        const ephemeralCode = this.registry.serializeEphemerals();
        await checkpointer.save(container.snapshot(ephemeralCode));
        emit({ type: 'CHECKPOINT_SAVED', executionId: container.executionId, timestamp: ts() });
    }

    // ── Build result ──────────────────────────────────────────────────────────

    private _buildResult(container: StateContainer<D>, error?: Error): ExecutionResult<D> {
        const exec = container.execution;
        return {
            executionId:    exec.executionId,
            data:           container.data as D,
            status:         exec.status,
            completedNodes: [...exec.completedNodes],
            iterations:     exec.iterations,
            interrupted:    exec.interrupted,
            error,
            snapshot: () => container.snapshot(this.registry.serializeEphemerals()),
        };
    }
}
