# @evolutese/runtime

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
