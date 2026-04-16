/**
 * EJEMPLO: Nodo Arquitecto (Self-Evolving Graph)
 *
 * Demuestra las capacidades Data-as-Code del Evolutese Runtime:
 *
 *  1. El grafo inicial tiene un solo nodo: "architect".
 *  2. El Architect analiza el estado, construye el flujo real dinámicamente
 *     y emite un EVOLVE_STRUCTURE con todos los nodos/aristas nuevos.
 *  3. Al final, se borra a sí mismo del grafo.
 *  4. El motor continúa con el flujo recién construido sin reiniciarse.
 *
 * Topología inicial:    architect → (nothing)
 * Topología tras EVOLVE: validate → scoreCheck → decide → approve | reject
 *
 * El nodo "architect" desaparece después de su ejecución.
 */

import { GraphBuilder, GraphExecutor } from "../index";
import { InMemoryCheckpointer } from "../../checkpoint/InMemoryCheckpointer";
import type { Instruction } from "../types";

// ─────────────────────────────────────────────
// Domain state
// ─────────────────────────────────────────────

// Extend Record<string, unknown> so LoanState satisfies the DataState constraint
// while still keeping full field-level type safety inside instructions.
interface LoanState extends Record<string, unknown> {
    applicantId: string;
    monthlyIncome: number;
    requestedAmount: number;
    creditScore: number;
    riskLevel: 'low' | 'medium' | 'high' | '';
    decision: 'approved' | 'rejected' | '';
    reason: string;
}

// ─────────────────────────────────────────────
// Instructions
// ─────────────────────────────────────────────

/**
 * The Architect Node.
 *
 * Responsibilities:
 *  - Inspect the initial state to decide which workflow to build.
 *  - Emit a EVOLVE_STRUCTURE patch that adds all required nodes and edges.
 *  - Delete itself from the graph (it's a one-shot bootstrap node).
 *
 * After this node completes, the graph contains the full loan workflow
 * and "architect" no longer exists in the topology.
 */
const architect: Instruction<LoanState> = async (ctx) => {
    console.log(`[Architect] Building workflow for applicant ${ctx.state.applicantId}`);

    // Determine which workflow variant to create based on loan amount
    const isLargeAmount = ctx.state.requestedAmount > 100_000;

    ctx.evolve({
        // ── Add operational nodes ───────────────────────────────────────────
        addNodes: [
            { id: 'validate',   instruction: 'validateApplication' },
            { id: 'scoreCheck', instruction: 'fetchCreditScore' },
            { id: 'assess',     instruction: 'assessRisk' },
            ...(isLargeAmount
                ? [{ id: 'manualReview', instruction: 'requestManualReview', type: 'interrupt' as const }]
                : []
            ),
            { id: 'decide',  instruction: 'makeDecision', type: 'router' as const },
            { id: 'approve', instruction: 'issueApproval' },
            { id: 'reject',  instruction: 'issueRejection' },
        ],

        // ── Wire edges ──────────────────────────────────────────────────────
        addEdges: [
            // architect → validate  (architect routes into the new workflow)
            { from: 'architect',  to: 'validate' },
            { from: 'validate',   to: 'scoreCheck' },
            { from: 'scoreCheck', to: 'assess' },
            ...(isLargeAmount
                ? [
                    // Large loans: assess → manualReview (interrupt) → decide
                    { from: 'assess',       to: 'manualReview' },
                    { from: 'manualReview', to: 'decide' },
                  ]
                : [
                    // Small loans: assess → decide directly
                    { from: 'assess', to: 'decide' },
                  ]
            ),
            { from: 'decide', to: 'approve', condition: 'isApproved' },
            { from: 'decide', to: 'reject',  condition: 'isRejected' },
        ],

        // ── Remove architect from the graph (self-deletion) ─────────────────
        // NOTE: this runs AFTER the architect's outgoing edges are processed,
        // so "validate" will receive its delivery correctly.
        removeNodes: ['architect'],
    }, 'Bootstrap complete — architect node is no longer needed');

    // Return a state update to mark the bootstrap phase
    return { reason: `Workflow built (${isLargeAmount ? 'large-amount' : 'standard'} variant)` };
};

const validateApplication: Instruction<LoanState> = async (ctx) => {
    console.log('[Validate] Checking application completeness');
    if (!ctx.state.applicantId || ctx.state.requestedAmount <= 0) {
        throw new Error('Invalid application data');
    }
    return {};
};

const fetchCreditScore: Instruction<LoanState> = async (ctx) => {
    console.log(`[ScoreCheck] Fetching credit score for ${ctx.state.applicantId}`);
    // Simulate async credit bureau call
    const score = 300 + Math.floor(Math.random() * 550); // 300–850
    console.log(`[ScoreCheck] Score: ${score}`);
    return { creditScore: score };
};

const assessRisk: Instruction<LoanState> = async (ctx) => {
    const { creditScore, requestedAmount, monthlyIncome } = ctx.state;
    const debtRatio = requestedAmount / (monthlyIncome * 12);

    let riskLevel: LoanState['riskLevel'];
    if (creditScore >= 720 && debtRatio < 3) riskLevel = 'low';
    else if (creditScore >= 620)             riskLevel = 'medium';
    else                                      riskLevel = 'high';

    console.log(`[Assess] Risk: ${riskLevel} (score=${creditScore}, debtRatio=${debtRatio.toFixed(2)})`);
    return { riskLevel };
};

const requestManualReview: Instruction<LoanState> = async (_ctx) => {
    // This is an 'interrupt' node — it pauses automatically.
    // This function runs right before the interrupt fires.
    console.log('[ManualReview] Escalating to human reviewer...');
    return {};
};

const makeDecision: Instruction<LoanState> = async (ctx) => {
    const { riskLevel, creditScore } = ctx.state;
    const approved = riskLevel === 'low' || (riskLevel === 'medium' && creditScore >= 680);
    console.log(`[Decision] ${approved ? 'APPROVE' : 'REJECT'}`);
    return { decision: approved ? 'approved' : 'rejected' };
};

const issueApproval: Instruction<LoanState> = async (ctx) => {
    console.log(`[Approve] Loan approved for ${ctx.state.applicantId} ✓`);
    return { reason: 'Application meets all credit requirements' };
};

const issueRejection: Instruction<LoanState> = async (ctx) => {
    console.log(`[Reject] Loan rejected for ${ctx.state.applicantId} ✗`);
    return { reason: `Risk level too high: ${ctx.state.riskLevel}` };
};

// ─────────────────────────────────────────────
// Assemble & run
// ─────────────────────────────────────────────

async function runLoanWorkflow() {
    const checkpointer = new InMemoryCheckpointer<LoanState>();
    const events: string[] = [];

    const { container, instructions, conditions } =
        new GraphBuilder<LoanState>('loan-approval')
            // ── Initial state ─────────────────────────────────────────────
            .data({
                applicantId: 'APP-2025-001',
                monthlyIncome: 5_000,
                requestedAmount: 50_000,  // < 100k → standard workflow
                creditScore: 0,
                riskLevel: '',
                decision: '',
                reason: '',
            })

            // ── Bootstrap topology: only the architect ────────────────────
            .node('architect', 'architect')

            // ── Instructions (code, separate from topology) ───────────────
            .instruction('architect',          architect)
            .instruction('validateApplication', validateApplication)
            .instruction('fetchCreditScore',    fetchCreditScore)
            .instruction('assessRisk',          assessRisk)
            .instruction('requestManualReview', requestManualReview)
            .instruction('makeDecision',        makeDecision)
            .instruction('issueApproval',       issueApproval)
            .instruction('issueRejection',      issueRejection)

            // ── Conditions ────────────────────────────────────────────────
            .condition('isApproved', (d) => d.decision === 'approved')
            .condition('isRejected', (d) => d.decision === 'rejected')

            .build();

    const executor = new GraphExecutor(instructions, conditions);

    const result = await executor.execute(container, {
        checkpointer,
        maxIterations: 20,
        onEvent: (e) => {
            events.push(`${e.type}${e.nodeId ? ` [${e.nodeId}]` : ''}`);
        },
    });

    console.log('\n─────────────────────────────────');
    console.log('Status:     ', result.status);
    console.log('Decision:   ', result.data.decision);
    console.log('Reason:     ', result.data.reason);
    console.log('Score:      ', result.data.creditScore);
    console.log('Risk:       ', result.data.riskLevel);
    console.log('Iterations: ', result.iterations);
    console.log('Completed:  ', result.completedNodes.join(' → '));
    console.log('\nEvent stream:\n ', events.join('\n  '));

    // Verify: "architect" was removed from the final topology
    const finalSnapshot = result.snapshot();
    const architectStillExists = 'architect' in finalSnapshot.topology.nodes;
    console.log('\n[Verify] Architect node removed from graph:', !architectStillExists);
    console.log('[Verify] Final topology nodes:', Object.keys(finalSnapshot.topology.nodes).join(', '));

    return result;
}

// Run
runLoanWorkflow().catch(console.error);

export { runLoanWorkflow };
