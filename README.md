# Evolutese

> Open-core declarative agent platform — runtime, SDK, CLI, and React components.

[![CI](https://github.com/evolutese/evolutese/actions/workflows/ci.yml/badge.svg)](https://github.com/evolutese/evolutese/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Packages

| Package | Version | Description |
|---------|---------|-------------|
| [`@evolutese/runtime`](./packages/runtime) | [![npm](https://img.shields.io/npm/v/@evolutese/runtime)](https://www.npmjs.com/package/@evolutese/runtime) | Core agent execution engine — headless, provider-agnostic, pluggable |
| [`@evolutese/agent-catalog`](./packages/agent-catalog) | [![npm](https://img.shields.io/npm/v/@evolutese/agent-catalog)](https://www.npmjs.com/package/@evolutese/agent-catalog) | Declarative agent registry and YAML loader |
| [`@evolutese/sdk`](./packages/sdk) | [![npm](https://img.shields.io/npm/v/@evolutese/sdk)](https://www.npmjs.com/package/@evolutese/sdk) | Node.js SDK for Express and Next.js backends |
| [`@evolutese/react`](./packages/react) | [![npm](https://img.shields.io/npm/v/@evolutese/react)](https://www.npmjs.com/package/@evolutese/react) | React components and hooks |
| [`@evolutese/connectors`](./packages/connectors) | [![npm](https://img.shields.io/npm/v/@evolutese/connectors)](https://www.npmjs.com/package/@evolutese/connectors) | Built-in connectors — mail (SMTP) |
| [`@evolutese/cli`](./packages/cli) | [![npm](https://img.shields.io/npm/v/@evolutese/cli)](https://www.npmjs.com/package/@evolutese/cli) | CLI — scaffold, dev server, validate, doctor |

## Quick Start

```bash
npm install -g @evolutese/cli
evolutese init
```

## Architecture

```
@evolutese/runtime        ← execution engine + LLM providers + shared types
       ↑
@evolutese/agent-catalog  ← YAML agent loader and registry
       ↑
@evolutese/sdk            ← Express / Next.js integration layer
       ↑
@evolutese/cli            ← developer tooling

@evolutese/react          ← React UI (depends on runtime)
@evolutese/connectors     ← optional built-in connectors (mail/SMTP)

examples/                 ← runnable examples and integration tests
  sdk/                    ← SDK patterns (YAML, custom connectors, Express, Next.js, programmatic)
  fullstack/              ← full-stack app scaffold (mirrors `evolutese init --mode app`)
  graph/                  ← graph executor examples
```

## Development

```bash
# Install dependencies
npm install

# Build all packages
npm run build

# Lint
npm run lint

# Test
npm run test
```

## Contributing

1. Fork the repository
2. Create a feature branch from `develop`: `git checkout -b feat/my-feature`
3. Commit your changes following [Conventional Commits](https://www.conventionalcommits.org/)
4. Open a pull request against `develop`

Releases are managed with [Changesets](https://github.com/changesets/changesets). Add a changeset for any user-facing change:

```bash
npx changeset
```

## License

MIT — see [LICENSE](LICENSE) for details.
