# @evolutese/runtime

The core, execution-agnostic, and headless agent runtime for Evolutese.

## Overview

`@evolutese/runtime` is the foundational engine of the Evolutese ecosystem. It handles agent orchestration, intent resolution, schema validation, and multi-threaded execution. Designed with an **Open Core** philosophy, the runtime is lean, modular, and vendor-agnostic.

### Key Features

- **Headless by Default**: Returns clean JSON execution results, allowing for custom UI implementation (CLI, API, PDF, etc.).
- **Provider-Agnostic LLM**: Supports any LLM provider via standard configuration.
- **Pluggable Connectors**: Ships with core connectors (Memory, Email, API) while allowing injection of premium connectors (Postgres, MongoDB) from enterprise modules.
- **Threaded Execution**: Built-in orchestration with short-term (chat history) and long-term (RAG) memory management.
- **TypeScript First**: Full type safety for agents, intents, and schemas.

## Installation

```bash
npm install @evolutese/runtime
```

## Quick Start (Headless)

```typescript
import { bootstrapRuntime } from "@evolutese/runtime";

async function main() {
  // 1. Initialize the runtime
  const runtime = await bootstrapRuntime({
    connectors: {
      // Register custom or base connectors
    }
  });

  // 2. Execute an intent
  const result = await runtime.executeAgent("agent_id", "intent_id", {
    param1: "value"
  });

  console.log(result); // Clean JSON data
}
```

## Advanced Usage (Web UI Presentation)

If you are building a web application and want to leverage Evolutese's dynamic form/table generation, use the `RuntimePresenter`:

```typescript
import { bootstrapRuntime, RuntimePresenter } from "@evolutese/runtime";

const runtime = await bootstrapRuntime({
  presenter: new RuntimePresenter()
});
```

## Professional/Enterprise Features

For persistence layers (Redis, Postgres), multi-tenant tool management, and advanced connectors, install:

```bash
npm install @evolutese/connectors-pro
```

## Architecture

| Component | Responsibility |
|-----------|----------------|
| `CoreRuntime` | The main execution pipeline. |
| `HeadlessPresenter` | (Default) Returns raw data for full flexibility. |
| `AgenticOrchestrator` | Manages LLM-driven complex interactions. |
| `WorkflowEngine` | Orchestrates multi-step executable workflows. |
| `StateManager` | Manages the lifecycle and history of intent executions. |

## License

Evolutese Runtime is open-core. See the LICENSE file for more information.
