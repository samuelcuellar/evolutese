# @evolutese/sdk

Node.js SDK for integrating the Evolutese agent runtime into Express and Next.js backends.

## Installation

```bash
npm install @evolutese/sdk
```

## Quick start

```typescript
import { EvoluteseClient } from '@evolutese/sdk';

const client = new EvoluteseClient({
  provider: 'openai',           // or 'anthropic' | 'google' | 'ollama' | 'openrouter'
  model:    'gpt-4o',
  apiKey:   process.env.OPENAI_API_KEY,
});

await client.init(); // loads agents from ./agents/ and bootstraps the runtime

// Fire-and-forget
const result = await client.execute({
  tenant_id: 'acme',
  intent:    'notifications.send_welcome_email',
  values:    { name: 'Alice', email: 'alice@example.com' },
});

// Streaming
await client.stream({ tenant_id: 'acme', intent: '...', values: {} }, (event) => {
  console.log(event);
});
```

## Express

```typescript
import express from 'express';
import { EvoluteseClient, createExpressHandler, createExpressRestHandler, createCatalogExpressHandler } from '@evolutese/sdk';

const client = new EvoluteseClient({ provider: 'openai', model: 'gpt-4o', apiKey: process.env.OPENAI_API_KEY });

async function bootstrap() {
  await client.init();
  const app = express();
  app.use(express.json());

  app.post('/api/assistant',       createExpressHandler(client));      // SSE streaming
  app.post('/api/assistant/sync',  createExpressRestHandler(client));  // REST JSON
  app.get('/api/agents',           createCatalogExpressHandler());     // agent catalog

  app.listen(4000);
}
bootstrap();
```

## Next.js App Router

```typescript
// app/api/assistant/route.ts
import { EvoluteseClient, createNextRoute, createNextRestRoute } from '@evolutese/sdk';

const client = new EvoluteseClient({ provider: 'openai', model: 'gpt-4o', apiKey: process.env.OPENAI_API_KEY });
await client.init();

export const POST = createNextRoute(client);      // SSE via Web Streams
// or:
// export const POST = createNextRestRoute(client); // REST JSON
```

## Programmatic agents (no YAML)

```typescript
import { EvoluteseClient, defineAgent } from '@evolutese/sdk';

const def = defineAgent('greeter')
  .name('Greeter')
  .action({ id: 'send', connector: 'mail', params: { to: '{{email}}', subject: 'Hi!', body: '{{body}}' } })
  .intent({ name: 'greet', type: 'workflow', steps: [{ id: 's1', action: 'send' }] })
  .build();

// One-shot — agent is registered then removed automatically
const result = await client.runAgent(def, 'greet', { email: 'alice@example.com', body: 'Hello!' });

// Persistent — stays in registry for the process lifetime
client.registerAgent(def);
const result2 = await client.execute({ tenant_id: 'default', intent: 'greeter.greet', values: { ... } });
```

## Local models (Ollama)

```typescript
const client = new EvoluteseClient({ provider: 'ollama', model: 'gemma3' });
await client.init(); // no API key required
```

## License

MIT
