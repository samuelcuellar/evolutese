# @evolutese/react

## 1.0.3

### Patch Changes

- 22296e9: Add i18n props to AgentPanel; fix runtime fill_form detection and Gemini retries

  **@evolutese/react**: Add `sendHint` and `closeLabel` props to `AgentPanel` so callers can pass translated keyboard-shortcut hint text instead of the hardcoded Spanish defaults.

  **@evolutese/runtime**: Fix `AgenticOrchestrator` to detect `__fill_form__` in both `_r.__fill_form__` and `_r.nextAction.result.__fill_form__`. Add retry logic (up to 2 retries) in `GoogleProvider` for empty STOP responses. Set `thinkingBudget: 512` to avoid Gemini function-calling failures.

  **@evolutese/sdk**: Remove duplicate `@evolutese/runtime` and `@evolutese/runtime/*` path aliases from `tsconfig.json`.

- Updated dependencies [22296e9]
  - @evolutese/runtime@1.0.3

## 1.0.2

### Patch Changes

- Updated dependencies [b8f512c]
  - @evolutese/runtime@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies [636b091]
  - @evolutese/runtime@1.0.1

## 1.0.0

### Minor Changes

- 3ff9a12: feat: AgentPanel speaking animation, mic props, orchestrator context retention, systemPromptSuffix

### Patch Changes

- Updated dependencies [3ff9a12]
  - @evolutese/runtime@1.0.0

## 0.3.1

### Patch Changes

- 4f5aaad: fix: GoogleProvider empty response + reduce log verbosity
- Updated dependencies [4f5aaad]
  - @evolutese/runtime@0.3.1

## 0.3.0

### Minor Changes

- **New component `AgentPanel`** — drawer/fullscreen chat panel alternative to `CommandPanel`. Supports `mode`, `open/onClose`, context chips, message types (`system`, `agent`, `user`, `tool`, `result`), quick-action suggestions, `isLoading` indicator, and a configurable `modelLabel`. Ships with full TypeScript declarations.
- `CommandPanel`: add `SuggestionCard` type (icon, description, accentColor), `onClear` prop, configurable `title`, `headerIcon`, `placeholder`, and labels. Auto-scrolls on new messages. Trace linger extended from 1.5 s → 3 s. Icons migrated to lucide-react `Send` + `Loader2`.
- Updated dependencies:
  - @evolutese/runtime@0.3.0

## 0.2.7

### Patch Changes

- Updated dependencies [3d3b5b5]
  - @evolutese/runtime@0.2.7

## 0.2.6

### Patch Changes

- 53e0d14: Fix bootstrapRuntime to merge base connectors (llm, db, api) with user-provided connectors instead of replacing them. Wire evolutese.config.ts into server.ts. Remove workflow and reconciliation blueprints that depend on unimplemented connectors. Upgrade nodemailer to ^8.0.5 and uuid to ^14.0.0.
- Updated dependencies [53e0d14]
  - @evolutese/runtime@0.2.6

## 0.2.5

### Patch Changes

- 16fe17c: Rewrite all package READMEs, add `evolutese agent new` docs, update npm package descriptions, and soften the open-core policy in the root README.
- Updated dependencies [16fe17c]
  - @evolutese/runtime@0.2.5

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

- Initial open-core release. React components and hooks for agent-powered UIs.
  - @evolutese/runtime@0.2.0
