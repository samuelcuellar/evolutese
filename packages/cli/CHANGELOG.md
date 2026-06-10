# @evolutese/cli

## 1.0.2

### Patch Changes

- Updated dependencies [b8f512c]
  - @evolutese/runtime@1.0.2
  - @evolutese/agent-catalog@1.0.2
  - @evolutese/sdk@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies [636b091]
  - @evolutese/runtime@1.0.1
  - @evolutese/agent-catalog@1.0.1
  - @evolutese/sdk@1.0.1

## 1.0.0

### Patch Changes

- Updated dependencies [3ff9a12]
  - @evolutese/agent-catalog@1.0.0
  - @evolutese/runtime@1.0.0
  - @evolutese/sdk@1.0.0

## 0.3.1

### Patch Changes

- Updated dependencies [4f5aaad]
  - @evolutese/runtime@0.3.1
  - @evolutese/agent-catalog@0.3.1
  - @evolutese/sdk@0.3.1

## 0.3.0

### Patch Changes

- Updated dependencies:
  - @evolutese/runtime@0.3.0
  - @evolutese/agent-catalog@0.3.0
  - @evolutese/sdk@0.3.0

## 0.2.7

### Patch Changes

- Updated dependencies [3d3b5b5]
  - @evolutese/runtime@0.2.7
  - @evolutese/sdk@0.2.7
  - @evolutese/agent-catalog@0.2.7

## 0.2.6

### Patch Changes

- 53e0d14: Fix bootstrapRuntime to merge base connectors (llm, db, api) with user-provided connectors instead of replacing them. Wire evolutese.config.ts into server.ts. Remove workflow and reconciliation blueprints that depend on unimplemented connectors. Upgrade nodemailer to ^8.0.5 and uuid to ^14.0.0.
- Updated dependencies [53e0d14]
  - @evolutese/runtime@0.2.6
  - @evolutese/agent-catalog@0.2.6
  - @evolutese/sdk@0.2.6

## 0.2.5

### Patch Changes

- 16fe17c: Rewrite all package READMEs, add `evolutese agent new` docs, update npm package descriptions, and soften the open-core policy in the root README.
- Updated dependencies [16fe17c]
  - @evolutese/runtime@0.2.5
  - @evolutese/agent-catalog@0.2.5
  - @evolutese/sdk@0.2.5

## 0.2.4

### Minor Changes

- New command `evolutese agent new` — interactive wizard to scaffold agent YAML from scratch. Detects app/headless project structure, validates against Zod schema before writing, and registers the agent in `registry.json`.

## 0.2.3

### Patch Changes

- `evolutese init --mode app` now copies all catalog blueprints instead of only `tasks`.
- Scaffold reads `@evolutese/*` versions dynamically from the CLI's own `package.json` — no more hardcoded fallbacks.
- Vite upgraded to `^6.4.2` and `@vitejs/plugin-react` to `^5.2.0` in the generated frontend — resolves CVE-2025-GHSA-67mh-4wv8-2f99.

## 0.2.2

### Patch Changes

- Fix: scaffold template no longer generates references to deprecated `@evolutese/shared` and `@evolutese/llm` packages. Fallback version bumped to `^0.2.1`. `@evolutese/cli` removed from generated app dependencies.

## 0.2.1

### Patch Changes

- Fix: removed unused import in `doctor` command. Version bump for consistency across all packages.

## 0.2.0

### Minor Changes

- Initial open-core release. Developer CLI — scaffold, dev server, validate, doctor.
  - @evolutese/runtime@0.2.0
  - @evolutese/agent-catalog@0.2.0
  - @evolutese/sdk@0.2.0
