# @evolutese/runtime

Core, headless agent execution engine for the Evolutese platform.

## Overview

`@evolutese/runtime` orchestrates agent intent resolution, schema validation, multi-step workflows, and LLM integration. It is **Open Core**: the engine and all built-in connectors (db, api, llm) are open-source; optional connectors (mail) live in `@evolutese/connectors`.

## Installation

```bash
npm install @evolutese/runtime
```

## Bootstrap

```typescript
import { bootstrapRuntime, getCoreRuntimeInstance } from '@evolutese/runtime';

await bootstrapRuntime({
  connectors: { /* named connector map */ },
  presenter:  new RuntimePresenter(), // optional — enables structured view output
});

const runtime = getCoreRuntimeInstance();
const result  = await runtime.executeIntent(
  { agentId: 'notifications', intentId: 'send_welcome_email', actionId: 'send_welcome_email', input: { name: 'Alice', email: 'alice@example.com' } },
  { tenantId: 'default' }
);
```

## LLM providers

| Provider | id | Notes |
|----------|----|-------|
| OpenAI | `openai` | Default |
| Anthropic | `anthropic` | |
| Google Gemini | `google` | |
| Ollama (local) | `ollama` | No API key — runs on `localhost:11434` |
| OpenRouter | `openrouter` | API key from openrouter.ai |

Configure at bootstrap:

```typescript
import { llmService, OllamaProvider } from '@evolutese/runtime';

// Custom base URL for Ollama
llmService.configure('ollama', { baseURL: 'http://192.168.1.5:11434/v1', model: 'llama3.2' });

// Custom provider (any OpenAI-compatible endpoint)
llmService.registerProvider(new OllamaProvider('http://my-server:11434/v1', 'phi4'));
```

## Browser-safe entrypoint

For frontend bundlers (React, Vue, Svelte) use the isomorphic sub-path — no Node.js APIs:

```typescript
import type { AgentDefinition, FlowStep } from '@evolutese/runtime/client';
import { consumeEvoluteseStream } from '@evolutese/runtime/client';
```

## Pluggable architecture

| Interface | Purpose |
|-----------|---------|
| `AgentResolver` | Custom agent lookup (replaces YAML registry) |
| `IStateManager` | Execution state — swap in Redis/Postgres |
| `IPresenter` | Output format — JSON, PDF, HTML |
| `RuntimePlugin` | Lifecycle hook — runs before any intent executes |
| `LLMProvider` | Custom LLM backend |

## License

Evolutese Runtime is open-core. See LICENSE for details.
