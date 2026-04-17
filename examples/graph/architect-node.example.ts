/**
 * EXAMPLE: Architect Node (Self-Evolving Graph)
 *
 * Demonstrates Data-as-Code capabilities of the Evolutese Runtime:
 *
 *  1. The initial graph has a single node: "architect".
 *  2. The Architect inspects the state, dynamically builds the real workflow,
 *     and emits an EVOLVE_STRUCTURE patch with all new nodes/edges.
 *  3. It then removes itself from the graph.
 *  4. The engine continues with the freshly built workflow without restarting.
 *
 * Initial topology:    architect → (nothing)
 * After EVOLVE:        validate → scoreCheck → assess → decide → approve | reject
 *
 * The "architect" node disappears after it executes.
 */

import {
  GraphBuilder,
  GraphExecutor,
  InMemoryCheckpointer,
  type Instruction,
} from "@evolutese/runtime";

// ─────────────────────────────────────────────
// Domain state
// ─────────────────────────────────────────────

interface LoanState extends Record<string, unknown> {
  applicantId: string;
  monthlyIncome: number;
  requestedAmount: number;
  creditScore: number;
  riskLevel: "low" | "medium" | "high" | "";
  decision: "approved" | "rejected" | "";
  reason: string;
}

// ─────────────────────────────────────────────
// Instructions
// ─────────────────────────────────────────────

/**
 * The Architect Node.
 *
 * Responsibilities:
 *  - Inspect the initial state to decide which workflow variant to build.
 *  - Emit an EVOLVE_STRUCTURE patch that adds all required nodes and edges.
 *  - Delete itself from the graph (one-shot bootstrap node).
 *
 * After this node completes, the graph contains the full loan workflow
 * and "architect" no longer exists in the topology.
 */
const architect: Instruction<LoanState> = async (ctx) => {
  console.log(`[Architect] Building workflow for applicant ${ctx.state.applicantId}`);

  const isLargeAmount = ctx.state.requestedAmount > 100_000;

  ctx.evolve(
    {
      addNodes: [
        { id: "validate",   instruction: "validateApplication" },
        { id: "scoreCheck", instruction: "fetchCreditScore" },
        { id: "assess",     instruction: "assessRisk" },
        ...(isLargeAmount
          ? [{ id: "manualReview", instruction: "requestManualReview", type: "interrupt" as const }]
          : []
        ),
        { id: "decide",  instruction: "makeDecision", type: "router" as const },
        { id: "approve", instruction: "issueApproval" },
        { id: "reject",  instruction: "issueRejection" },
      ],
      addEdges: [
        { from: "architect",  to: "validate" },
        { from: "validate",   to: "scoreCheck" },
        { from: "scoreCheck", to: "assess" },
        ...(isLargeAmount
          ? [
              { from: "assess",       to: "manualReview" },
              { from: "manualReview", to: "decide" },
            ]
          : [{ from: "assess", to: "decide" }]
        ),
        { from: "decide", to: "approve", condition: "isApproved" },
        { from: "decide", to: "reject",  condition: "isRejected" },
      ],
      // Self-deletion: runs after architect's outgoing edges are processed
      removeNodes: ["architect"],
    },
    "Bootstrap complete — architect node is no longer needed"
  );

  return { reason: `Workflow built (${isLargeAmount ? "large-amount" : "standard"} variant)` };
};

const validateApplication: Instruction<LoanState> = async (ctx) => {
  console.log("[Validate] Checking application completeness");
  if (!ctx.state.applicantId || ctx.state.requestedAmount <= 0) {
    throw new Error("Invalid application data");
  }
  return {};
};

const fetchCreditScore: Instruction<LoanState> = async (ctx) => {
  console.log(`[ScoreCheck] Fetching credit score for ${ctx.state.applicantId}`);
  const score = 300 + Math.floor(Math.random() * 550); // 300–850
  console.log(`[ScoreCheck] Score: ${score}`);
  return { creditScore: score };
};

const assessRisk: Instruction<LoanState> = async (ctx) => {
  const { creditScore, requestedAmount, monthlyIncome } = ctx.state;
  const debtRatio = requestedAmount / (monthlyIncome * 12);

  let riskLevel: LoanState["riskLevel"];
  if (creditScore >= 720 && debtRatio < 3) riskLevel = "low";
  else if (creditScore >= 620)             riskLevel = "medium";
  else                                     riskLevel = "high";

  console.log(`[Assess] Risk: ${riskLevel} (score=${creditScore}, debtRatio=${debtRatio.toFixed(2)})`);
  return { riskLevel };
};

const requestManualReview: Instruction<LoanState> = async (_ctx) => {
  // Interrupt node — pauses automatically. This runs right before the interrupt fires.
  console.log("[ManualReview] Escalating to human reviewer...");
  return {};
};

const makeDecision: Instruction<LoanState> = async (ctx) => {
  const { riskLevel, creditScore } = ctx.state;
  const approved = riskLevel === "low" || (riskLevel === "medium" && creditScore >= 680);
  console.log(`[Decision] ${approved ? "APPROVE" : "REJECT"}`);
  return { decision: approved ? "approved" : "rejected" };
};

const issueApproval: Instruction<LoanState> = async (ctx) => {
  console.log(`[Approve] Loan approved for ${ctx.state.applicantId} ✓`);
  return { reason: "Application meets all credit requirements" };
};

const issueRejection: Instruction<LoanState> = async (ctx) => {
  console.log(`[Reject] Loan rejected for ${ctx.state.applicantId} ✗`);
  return { reason: `Risk level too high: ${ctx.state.riskLevel}` };
};

// ─────────────────────────────────────────────
// Assemble & run
// ─────────────────────────────────────────────

async function run() {
  const checkpointer = new InMemoryCheckpointer<LoanState>();
  const events: string[] = [];

  const { container, instructions, conditions } = new GraphBuilder<LoanState>("loan-approval")
    .data({
      applicantId:     "APP-2025-001",
      monthlyIncome:   5_000,
      requestedAmount: 50_000, // < 100k → standard workflow
      creditScore:     0,
      riskLevel:       "",
      decision:        "",
      reason:          "",
    })
    .node("architect", "architect")
    .instruction("architect",          architect)
    .instruction("validateApplication", validateApplication)
    .instruction("fetchCreditScore",    fetchCreditScore)
    .instruction("assessRisk",          assessRisk)
    .instruction("requestManualReview", requestManualReview)
    .instruction("makeDecision",        makeDecision)
    .instruction("issueApproval",       issueApproval)
    .instruction("issueRejection",      issueRejection)
    .condition("isApproved", (d) => d.decision === "approved")
    .condition("isRejected", (d) => d.decision === "rejected")
    .build();

  const executor = new GraphExecutor(instructions, conditions);

  const result = await executor.execute(container, {
    checkpointer,
    maxIterations: 20,
    onEvent: (e) => events.push(`${e.type}${e.nodeId ? ` [${e.nodeId}]` : ""}`),
  });

  console.log("\n─────────────────────────────────");
  console.log("Status:     ", result.status);
  console.log("Decision:   ", result.data.decision);
  console.log("Reason:     ", result.data.reason);
  console.log("Score:      ", result.data.creditScore);
  console.log("Risk:       ", result.data.riskLevel);
  console.log("Iterations: ", result.iterations);
  console.log("Completed:  ", result.completedNodes.join(" → "));
  console.log("\nEvent stream:\n ", events.join("\n  "));

  const finalSnapshot = result.snapshot();
  const architectStillExists = "architect" in finalSnapshot.topology.nodes;
  console.log("\n[Verify] Architect removed from graph:", !architectStillExists);
  console.log("[Verify] Final topology:", Object.keys(finalSnapshot.topology.nodes).join(", "));

  return result;
}

if (require.main === module) {
  run().catch(console.error);
}

export { run };
