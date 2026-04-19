# @evolutese/cli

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
