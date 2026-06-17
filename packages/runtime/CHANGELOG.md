# @evolutese/runtime

## 1.0.3

### Patch Changes

- 22296e9: Add i18n props to AgentPanel; fix runtime fill_form detection and Gemini retries

  **@evolutese/react**: Add `sendHint` and `closeLabel` props to `AgentPanel` so callers can pass translated keyboard-shortcut hint text instead of the hardcoded Spanish defaults.

  **@evolutese/runtime**: Fix `AgenticOrchestrator` to detect `__fill_form__` in both `_r.__fill_form__` and `_r.nextAction.result.__fill_form__`. Add retry logic (up to 2 retries) in `GoogleProvider` for empty STOP responses. Set `thinkingBudget: 512` to avoid Gemini function-calling failures.

  **@evolutese/sdk**: Remove duplicate `@evolutese/runtime` and `@evolutese/runtime/*` path aliases from `tsconfig.json`.

## 1.0.2

### Patch Changes

- b8f512c: Fix gemini-2.5-\* returning empty responses when thinking mode is active: set thinkingBudget=0 in generationConfig when tools are present to disable thinking for function-calling requests. Also fix STEP_COMPLETE for LLM intent steps to pass {type:"llm_intent"} in data so the server-side filter correctly suppresses intermediate steps (was sending raw llmResult, breaking the type check).

## 1.0.1

### Patch Changes

- 636b091: Fix GoogleProvider empty response error: log finishReason and safetyRatings for diagnosis, surface text() errors instead of silencing them, and serialize Error objects correctly in catch block.

## 1.0.0

### Minor Changes

- 3ff9a12: feat: AgentPanel speaking animation, mic props, orchestrator context retention, systemPromptSuffix

## 0.3.1

### Patch Changes

- 4f5aaad: fix: GoogleProvider empty response + reduce log verbosity

## 0.3.0

### Minor Changes

- ThreadManager: add `deleteThread()` to `IThreadManager` interface and implementation — enables clearing conversation history programmatically.
- ThreadManager: remove auto-memorize from `addMessage` — eliminates cross-session memory contamination where previous thread data leaked into new sessions.
- AgenticOrchestrator: harden system prompt with strict no-fabrication rule and context-continuity retry instruction — reduces hallucinated responses when context is ambiguous.

## 0.2.7

### Patch Changes

- 3d3b5b5: Fix LLM provider configuration to respect `LLM_PROVIDER`, `LLM_API_KEY`, and `LLM_MODEL` env vars.
  - `LLMService`: `defaultProviderName` now reads `LLM_PROVIDER` (falls back to `openai`)
  - `LLMConnector`: constructor reads `LLM_API_KEY` / `LLM_PROVIDER` instead of hardcoded `OPENAI_API_KEY`
  - `CoreRuntime`: fallback API key and model now prefer `LLM_*` vars over `OPENAI_*`
  - `EvoluteseClient._executeIntent`: propagates `llmConfig` to `runtime.executeIntent` (was silently dropped, causing "OpenAIProvider not configured" errors when using non-OpenAI providers via intent execution)
  - `EvoluteseClient`: new `agentsDir` option to configure agents directory path
  - `EvoluteseClient`: new `agents` option to pass inline YAML strings or parsed `AgentDefinition` objects, enabling use in environments without a filesystem (e.g. Cloudflare Workers)

## 0.2.6

### Patch Changes

- 53e0d14: Fix bootstrapRuntime to merge base connectors (llm, db, api) with user-provided connectors instead of replacing them. Wire evolutese.config.ts into server.ts. Remove workflow and reconciliation blueprints that depend on unimplemented connectors. Upgrade nodemailer to ^8.0.5 and uuid to ^14.0.0.

## 0.2.5

### Patch Changes

- 16fe17c: Rewrite all package READMEs, add `evolutese agent new` docs, update npm package descriptions, and soften the open-core policy in the root README.

## 0.2.4

### Patch Changes

- Exported `DataConnector` type from public index.

## 0.2.3

### Patch Changes

- Upgraded `@anthropic-ai/sdk` to `^0.50.0`, `@google/generative-ai` to `^0.24.0`, and `openai` to `^5.x` — eliminates `node-domexception` deprecation warning on install.

## 0.2.2

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.1

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.0

### Minor Changes

- Initial open-core release. Core agent execution engine with LLM providers (OpenAI, Anthropic, Google), graph/workflow primitives, ephemeral E-Nodes, JIT injection, checkpointing, and sandboxed execution. Absorbs previously separate `@evolutese/shared` and `@evolutese/llm` packages.
