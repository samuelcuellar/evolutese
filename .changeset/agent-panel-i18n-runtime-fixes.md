---
"@evolutese/react": minor
"@evolutese/runtime": patch
"@evolutese/sdk": patch
"@evolutese/agent-catalog": patch
"@evolutese/cli": patch
"@evolutese/connectors": patch
---

Add i18n props to AgentPanel; fix runtime fill_form detection and Gemini retries

**@evolutese/react**: Add `sendHint` and `closeLabel` props to `AgentPanel` so callers can pass translated keyboard-shortcut hint text instead of the hardcoded Spanish defaults.

**@evolutese/runtime**: Fix `AgenticOrchestrator` to detect `__fill_form__` in both `_r.__fill_form__` and `_r.nextAction.result.__fill_form__`. Add retry logic (up to 2 retries) in `GoogleProvider` for empty STOP responses. Set `thinkingBudget: 512` to avoid Gemini function-calling failures.

**@evolutese/sdk**: Remove duplicate `@evolutese/runtime` and `@evolutese/runtime/*` path aliases from `tsconfig.json`.
