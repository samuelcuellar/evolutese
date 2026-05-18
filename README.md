# Evolutese

> The agent runtime that powers [Evolutese Cloud](https://evolutese.com) — open-core, MIT licensed.

[![npm](https://img.shields.io/npm/v/@evolutese/runtime)](https://www.npmjs.com/package/@evolutese/runtime)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![CI](https://github.com/evolutese/evolutese/actions/workflows/ci.yml/badge.svg)](https://github.com/evolutese/evolutese/actions/workflows/ci.yml)

Evolutese is a declarative agent runtime for Node.js. Define agents in YAML or TypeScript, wire them to any LLM or connector, and expose them through Express, Next.js, or the React SDK — without building orchestration infrastructure from scratch.

The same engine runs in production at Evolutese Cloud.

---

## Get started in 60 seconds

```bash
npm install -g @evolutese/cli
evolutese init
```

```
✔ Choose mode: App (BE + FE, recommended)
✔ App name: my-app
✔ LLM provider: Google (Gemini)
✔ Model: gemini-2.5-flash

✔ Created backend/package.json
✔ Created backend/server.ts
✔ Created backend/evolutese.config.ts
✔ Copied blueprint tasks  → backend/agents/tasks/agent.yml
✔ Copied blueprint invoice → backend/agents/invoice/agent.yml
✔ Copied blueprint customers → backend/agents/customers/agent.yml
... (7 blueprints total)
✔ Created frontend/ (Vite + React)
✔ Written to backend/.env

Next steps:
  cd my-app/backend && npm install && npm run dev
  cd my-app/frontend && npm install && npm run dev

  Backend  → http://localhost:4000
  Frontend → http://localhost:3000
```

---

## How it works

Agents are defined declaratively. The runtime handles routing, LLM calls, memory, and execution:

```yaml
# agents/invoice/agent.yml
id: invoice
name: Invoice Agent
version: 1.0.0
description: Create and manage invoices

intents:
  - name: draft_invoice
    type: workflow
    input_schema:
      type: object
      properties:
        customer: { type: string }
        amount:   { type: number }
        items:    { type: string }
      required: [customer, amount]
    steps:
      - id: step_lookup_customer
        action: customers.search_customer_by_name
        params: { name: "{{customer}}" }
      - id: step_create
        action: mongo
        params:
          collection: invoices
          insert: { customer: "{{customer}}", amount: "{{amount}}", items: "{{items}}" }
```

Call it from your backend:

```typescript
import { EvoluteseClient } from '@evolutese/sdk';

const client = new EvoluteseClient({
  provider: 'google',
  model:    'gemini-2.5-flash',
  apiKey:   process.env.GOOGLE_API_KEY,
});

await client.init();

// Direct intent call
const result = await client.execute({
  tenant_id: 'acme',
  intent:    'invoice.draft_invoice',
  values:    { customer: 'John', amount: 200, items: 'Dell Laptop' },
});

// Or let the LLM route it from free text
const result = await client.execute({
  tenant_id: 'acme',
  text: 'Create an invoice for John, 200 EUR for a Dell laptop',
});
```

---

## LLM providers

| Provider | Value |
|----------|-------|
| `openai` | OpenAI (GPT-4o, etc.) |
| `anthropic` | Claude |
| `google` | Gemini |
| `ollama` | Local models — no API key required |
| `openrouter` | 200+ models via OpenRouter |

```typescript
// Local model, no API key
const client = new EvoluteseClient({ provider: 'ollama', model: 'gemma3' });
```

---

## Packages

| Package | Description |
|---------|-------------|
| [`@evolutese/runtime`](./packages/runtime) | Core execution engine — graph executor, LLM service, memory, checkpointing |
| [`@evolutese/agent-catalog`](./packages/agent-catalog) | YAML agent registry and loader — 7 ready-to-use blueprints included |
| [`@evolutese/sdk`](./packages/sdk) | Express / Next.js integration, `EvoluteseClient`, programmatic agent API |
| [`@evolutese/react`](./packages/react) | React components and hooks (`useAgent`, `AgentBar`, `AgentPanel`, `CommandPanel`, `DynamicViewSlot`) |
| [`@evolutese/connectors`](./packages/connectors) | Built-in connectors — MongoDB (+ in-memory fallback), SMTP mail |
| [`@evolutese/cli`](./packages/cli) | `evolutese init`, `agent new`, `validate`, `dev`, `doctor` |

---

## Programmatic agents (no YAML)

```typescript
import { EvoluteseClient, defineAgent } from '@evolutese/sdk';

const def = defineAgent('greeter')
  .name('Greeter')
  .action({ id: 'send', connector: 'mail', params: { to: '{{email}}', subject: 'Hi!' } })
  .intent({ name: 'greet', type: 'workflow', steps: [{ id: 's1', action: 'send' }] })
  .build();

const result = await client.runAgent(def, 'greet', { email: 'alice@example.com' });
```

---

## CLI commands

```bash
evolutese init          # scaffold a full-stack project
evolutese agent new     # create a new agent interactively
evolutese validate      # validate agent YAML files
evolutese dev           # start the dev server
evolutese doctor        # check environment and config
```

---

## Contributing

Contributions are welcome — bugfixes, docs, tests, and new connectors are especially appreciated.

1. Fork the repository
2. Create a feature branch from `develop`: `git checkout -b feat/my-feature`
3. Commit your changes following [Conventional Commits](https://www.conventionalcommits.org/)
4. Open a pull request against `develop`

### Open Core Policy

This repository contains the core engine, CLI, and local development framework of Evolutese. Our goal is to provide a robust, standalone runtime that developers can use and build on freely.

To maintain a clear distinction between the community version and our enterprise offerings, features specifically designed for large-scale production — such as distributed memory (Redis), multi-tenancy, and the Agent Studio — are exclusive to [Evolutese Cloud](https://evolutese.com).

Releases are managed with [Changesets](https://github.com/changesets/changesets). Add a changeset for any user-facing change:

```bash
npx changeset
```

---

## License

MIT — the same runtime that powers [Evolutese Cloud](https://evolutese.com).
