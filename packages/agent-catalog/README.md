# @evolutese/agent-catalog

Agent registry and declarative YAML loader for the Evolutese platform.

## Installation

```bash
npm install @evolutese/agent-catalog
```

## Usage

```typescript
import { AgentRegistry } from '@evolutese/agent-catalog';
import { setAgentResolver, bootstrapRuntime, type AgentResolver } from '@evolutese/runtime';

// Point to your agents directory
AgentRegistry.configure({ agentsDir: './agents' });
await AgentRegistry.loadFromRegistry();

// Wire into the runtime
setAgentResolver(AgentRegistry as unknown as AgentResolver);
await bootstrapRuntime({ connectors: { /* ... */ } });
```

## Programmatic registration (no YAML)

```typescript
import { AgentRegistry } from '@evolutese/agent-catalog';
import type { AgentDefinition } from '@evolutese/runtime';

const definition: AgentDefinition = {
  id: 'greeter',
  name: 'Greeter',
  version: '1.0.0',
  actions: [{ id: 'send', connector: 'mail', params: { to: '{{email}}', subject: 'Hi!', body: '{{body}}' } }],
  intents: [{ name: 'greet', type: 'workflow', steps: [{ id: 's1', action: 'send' }] }],
};

AgentRegistry.registerAgent(definition); // static convenience wrapper
```

## Agent YAML format

```yaml
id: my-agent
name: My Agent
version: "1.0.0"
description: What this agent does
connectors: [llm, mail, db]

actions:
  - id: compose
    connector: llm
    params:
      objective: Write a short email body.

intents:
  - name: send_email
    type: workflow
    input_schema:
      type: object
      required: [email, name]
      properties:
        email: { type: string }
        name:  { type: string }
    steps:
      - id: s1
        action: compose
        params: { input: { name: "{{name}}" } }
```

## Custom storage

Implement `AgentStorage` to load agents from a database or remote API:

```typescript
import { AgentStorage } from '@evolutese/agent-catalog';
import type { AgentDefinition } from '@evolutese/runtime';

class MyDbStorage implements AgentStorage {
  async load(id: string, tenantId?: string): Promise<AgentDefinition | null> { /* ... */ }
  async loadAll(tenantId?: string): Promise<AgentDefinition[]> { /* ... */ }
  async save(id: string, def: AgentDefinition, tenantId?: string): Promise<void> { /* ... */ }
}

AgentRegistry.setStorage(new MyDbStorage());
```

## License

MIT
