/**
 * Isomorphic/Browser-safe Exports
 * 
 * This entrypoint is guaranteed to be safe for React, Vue, Svelte, and other
 * frontend bundlers. It does NOT import NodeJS APIs or LLM SDKs natively.
 * 
 * If you are building a UI, always import from "@evolutese/runtime/client"
 * instead of "@evolutese/runtime".
 */

export { consumeEvoluteseStream } from "./utils/stream";
export type { StreamExecutionOptions } from "./utils/stream";

export * from "./types/agent.types";
export * from "./types/execution.types";
export * from "./types/thread.types";
export * from "./types/presenter.types";
export * from "./types/flow.types";
export * from "./types/connector-base.types";

export type { AIProvider, AIModel } from "./config/ai-models";
