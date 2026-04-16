# @evolutese/agent-catalog

Agent registry and declarative loader for the Evolutese platform. Discovers and loads agent definitions from the file system or custom storage backends.

## Installation

```bash
npm install @evolutese/agent-catalog
```

## Usage

```typescript
import { AgentCatalog } from '@evolutese/agent-catalog';

const catalog = new AgentCatalog({
  agentsDir: './agents'
});

// Load all agents from the directory
await catalog.load();

// Get a specific agent by ID
const agent = catalog.get('my-agent');

// List all registered agents
const agents = catalog.list();
```

## Agent definition (YAML/JSON)

```yaml
id: my-agent
name: My Agent
intents:
  - id: greet
    type: llm
    prompt: 'Say hello to {{input.name}}'
```

## Custom storage

Implement the `AgentStorage` interface to load agents from a database, remote API, or any other source:

```typescript
import { AgentStorage } from '@evolutese/agent-catalog';

class MyStorage implements AgentStorage {
  async load() { /* return AgentDefinitionSchema[] */ }
}
```

## License

MIT
