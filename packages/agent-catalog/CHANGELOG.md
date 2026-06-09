# @evolutese/agent-catalog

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

- Updated dependencies [4f5aaad]
  - @evolutese/runtime@0.3.1

## 0.3.0

### Patch Changes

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

- `lib/agents/` now included in published package — all catalog blueprints (customers, workflow, invoice, claim, tasks, users, reconciliation) are available to the CLI scaffold.

## 0.2.2

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.1

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.0

### Minor Changes

- Initial open-core release. Declarative YAML agent registry and loader.
  - @evolutese/runtime@0.2.0
