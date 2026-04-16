import type { DataState, NodeDescriptor, EdgeDescriptor } from "../shared/index";
import { StateContainer } from "./StateContainer";
import type { InstructionMap, ConditionMap } from "./types";

/**
 * GraphBuilder — fluent API for constructing a StateContainer.
 *
 * Separates topology (data) from instructions (code), enforcing the
 * Data-as-Code contract: the graph is a value; executors are registered
 * separately and looked up by key at runtime.
 *
 * ```ts
 * const { container, instructions, conditions } =
 *   new GraphBuilder<LoanState>('loan-approval')
 *     .data({ applicantId: 'abc', score: 0, decision: '' })
 *     .node('architect',  'setupWorkflow')
 *     .node('scoreCheck', 'checkCreditScore')
 *     .node('decide',     'makeDecision', { type: 'router' })
 *     .node('approve',    'sendApproval')
 *     .node('reject',     'sendRejection')
 *     .edge('architect',  'scoreCheck')
 *     .edge('scoreCheck', 'decide')
 *     .edge('decide',     'approve', 'isHighScore')
 *     .edge('decide',     'reject',  'isLowScore')
 *     .instruction('setupWorkflow',    setupWorkflowFn)
 *     .instruction('checkCreditScore', checkCreditScoreFn)
 *     .instruction('makeDecision',     makeDecisionFn)
 *     .instruction('sendApproval',     sendApprovalFn)
 *     .instruction('sendRejection',    sendRejectionFn)
 *     .condition('isHighScore', (d) => d.score > 700)
 *     .condition('isLowScore',  (d) => d.score <= 700)
 *     .build();
 *
 * const executor  = new GraphExecutor(instructions, conditions);
 * const result    = await executor.execute(container);
 * ```
 */
export class GraphBuilder<D extends DataState = DataState> {

    private _data: D = {} as D;
    private _startNode?: string;
    private _nodes: NodeDescriptor[] = [];
    private _edges: EdgeDescriptor[] = [];
    private _instructions: InstructionMap<D> = {};
    private _conditions: ConditionMap<D> = {};
    private _executionId?: string;

    constructor(private readonly _graphId: string) { }

    // ── Topology (data) ───────────────────────────────────────────────────────

    data(initialData: D): this {
        this._data = initialData;
        return this;
    }

    executionId(id: string): this {
        this._executionId = id;
        return this;
    }

    node(
        id: string,
        instruction: string,
        options?: Pick<NodeDescriptor, 'type' | 'meta'>
    ): this {
        this._nodes.push({ id, instruction, ...options });
        return this;
    }

    interruptNode(id: string, meta?: NodeDescriptor['meta']): this {
        this._nodes.push({ id, instruction: '__interrupt__', type: 'interrupt', meta });
        return this;
    }

    edge(from: string, to: string | string[], condition?: string): this {
        this._edges.push({ from, to, condition });
        return this;
    }

    startNode(nodeId: string): this {
        this._startNode = nodeId;
        return this;
    }

    // ── Instructions & conditions (code) ─────────────────────────────────────

    instruction(key: string, fn: InstructionMap<D>[string]): this {
        (this._instructions as Record<string, InstructionMap<D>[string]>)[key] = fn;
        return this;
    }

    condition(key: string, fn: ConditionMap<D>[string]): this {
        (this._conditions as Record<string, ConditionMap<D>[string]>)[key] = fn;
        return this;
    }

    // ── Build ─────────────────────────────────────────────────────────────────

    build(): {
        container: StateContainer<D>;
        instructions: InstructionMap<D>;
        conditions: ConditionMap<D>;
    } {
        if (this._nodes.length === 0) {
            throw new Error(`[GraphBuilder] Graph '${this._graphId}' has no nodes`);
        }

        const startNode = this._startNode ?? this._nodes[0].id;

        const container = StateContainer.create<D>(
            this._data,
            {
                startNode,
                nodes: Object.fromEntries(this._nodes.map(n => [n.id, n])),
                edges: [...this._edges],
            },
            this._executionId
        );

        return {
            container,
            instructions: { ...this._instructions },
            conditions: { ...this._conditions },
        };
    }
}
