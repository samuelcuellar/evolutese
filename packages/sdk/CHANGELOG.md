# @evolutese/sdk

## 1.0.3

### Patch Changes

- 22296e9: Add i18n props to AgentPanel; fix runtime fill_form detection and Gemini retries

  **@evolutese/react**: Add `sendHint` and `closeLabel` props to `AgentPanel` so callers can pass translated keyboard-shortcut hint text instead of the hardcoded Spanish defaults.

  **@evolutese/runtime**: Fix `AgenticOrchestrator` to detect `__fill_form__` in both `_r.__fill_form__` and `_r.nextAction.result.__fill_form__`. Add retry logic (up to 2 retries) in `GoogleProvider` for empty STOP responses. Set `thinkingBudget: 512` to avoid Gemini function-calling failures.

  **@evolutese/sdk**: Remove duplicate `@evolutese/runtime` and `@evolutese/runtime/*` path aliases from `tsconfig.json`.

- Updated dependencies [22296e9]
  - @evolutese/runtime@1.0.3
  - @evolutese/agent-catalog@1.0.3

## 1.0.2

### Patch Changes

- Updated dependencies [b8f512c]
  - @evolutese/runtime@1.0.2
  - @evolutese/agent-catalog@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies [636b091]
  - @evolutese/runtime@1.0.1
  - @evolutese/agent-catalog@1.0.1

## 1.0.0

### Minor Changes

- 3ff9a12: feat: AgentPanel speaking animation, mic props, orchestrator context retention, systemPromptSuffix

### Patch Changes

- Updated dependencies [3ff9a12]
  - @evolutese/agent-catalog@1.0.0
  - @evolutese/runtime@1.0.0

## 0.3.1

### Patch Changes

- Updated dependencies [4f5aaad]
  - @evolutese/runtime@0.3.1
  - @evolutese/agent-catalog@0.3.1

## 0.3.0

### Minor Changes

- `EvoluteseClient`: add `clearThread(threadId)` — deletes a conversation thread via `threadManager.deleteThread()`, enabling clients to reset session state.
- `ExecutionResult`: add `threadId` field — free-text responses now surface the thread ID so callers can pass it back for continued conversations.
- Updated dependencies:
  - @evolutese/runtime@0.3.0
  - @evolutese/agent-catalog@0.3.0

## 0.2.7

### Patch Changes

- 3d3b5b5: Fix LLM provider configuration to respect `LLM_PROVIDER`, `LLM_API_KEY`, and `LLM_MODEL` env vars.
  - `LLMService`: `defaultProviderName` now reads `LLM_PROVIDER` (falls back to `openai`)
  - `LLMConnector`: constructor reads `LLM_API_KEY` / `LLM_PROVIDER` instead of hardcoded `OPENAI_API_KEY`
  - `CoreRuntime`: fallback API key and model now prefer `LLM_*` vars over `OPENAI_*`
  - `EvoluteseClient._executeIntent`: propagates `llmConfig` to `runtime.executeIntent` (was silently dropped, causing "OpenAIProvider not configured" errors when using non-OpenAI providers via intent execution)
  - `EvoluteseClient`: new `agentsDir` option to configure agents directory path
  - `EvoluteseClient`: new `agents` option to pass inline YAML strings or parsed `AgentDefinition` objects, enabling use in environments without a filesystem (e.g. Cloudflare Workers)

- Updated dependencies [3d3b5b5]
  - @evolutese/runtime@0.2.7
  - @evolutese/agent-catalog@0.2.7

## 0.2.6

### Patch Changes

- 53e0d14: Fix bootstrapRuntime to merge base connectors (llm, db, api) with user-provided connectors instead of replacing them. Wire evolutese.config.ts into server.ts. Remove workflow and reconciliation blueprints that depend on unimplemented connectors. Upgrade nodemailer to ^8.0.5 and uuid to ^14.0.0.
- Updated dependencies [53e0d14]
  - @evolutese/runtime@0.2.6
  - @evolutese/agent-catalog@0.2.6

## 0.2.5

### Patch Changes

- 16fe17c: Rewrite all package READMEs, add `evolutese agent new` docs, update npm package descriptions, and soften the open-core policy in the root README.
- Updated dependencies [16fe17c]
  - @evolutese/runtime@0.2.5
  - @evolutese/agent-catalog@0.2.5

## 0.2.4

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.3

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.2

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.1

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.0

### Minor Changes

- Initial open-core release. Express and Next.js integration layer.
  - @evolutese/runtime@0.2.0
  - @evolutese/agent-catalog@0.2.0
