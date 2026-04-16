// ── Core engine ───────────────────────────────────────────────────────────────
export { GraphExecutor } from "./GraphExecutor";
export { GraphBuilder } from "./GraphBuilder";
export { StateContainer } from "./StateContainer";
export { EvolutionEngine, buildOutEdgeMap, computeInDegree, edgeKey } from "./EvolutionEngine";
export { CloudBridge } from "./CloudBridge";
export type { CloudBridgeConfig } from "./CloudBridge";

// ── Ephemeral node system ─────────────────────────────────────────────────────
export { EphemeralRegistry } from "./ephemeral/EphemeralRegistry";
export { SandboxedExecutor, sandboxedExecutor } from "./ephemeral/SandboxedExecutor";
export { CapabilityGuard } from "./ephemeral/CapabilityGuard";
export { JITInjector } from "./ephemeral/JITInjector";
export type { EphemeralNodeDefinition, InjectionEdgeLogic } from "./ephemeral/JITInjector";

// ── Types ─────────────────────────────────────────────────────────────────────
export { route, isRouteResult } from "./types";
export type {
    Instruction,
    InstructionMap,
    ConditionFn,
    ConditionMap,
    NodeContext,
    RouteResult,
    RunOptions,
    ExecutionResult,
} from "./types";
