# @evolutese/sdk

Node.js SDK for building agent-powered backends with Evolutese. Integrates with Express and Next.js — handles routing, LLM calls, streaming, and agent catalog out of the box.

## Installation

```bash
npm install @evolutese/sdk
```

## Quick start

```typescript
import { EvoluteseClient } from '@evolutese/sdk';

const client = new EvoluteseClient({
  provider: 'google',   // 'openai' | 'anthropic' | 'google' | 'ollama' | 'openrouter'
  model:    'gemini-2.5-flash',
  apiKey:   process.env.GOOGLE_API_KEY,
});

await client.init(); // loads agents from ./agents/ and bootstraps the runtime

// Call an intent directly
const result = await client.execute({
  tenant_id: 'acme',
  intent:    'invoice.draft_invoice',
  values:    { customer: 'Alice', amount: 200 },
});

// Or let the LLM route from free text
const result = await client.execute({
  tenant_id: 'acme',
  text: 'Create an invoice for Alice for 200 EUR',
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

  app.post('/api/assistant',      createExpressHandler(client));     // SSE streaming
  app.post('/api/assistant/sync', createExpressRestHandler(client)); // REST JSON
  app.get('/api/agents',          createCatalogExpressHandler());    // agent catalog

  app.listen(4000);
}
bootstrap();
```

## Next.js App Router

```typescript
// app/api/assistant/route.ts
import { EvoluteseClient, createNextRoute } from '@evolutese/sdk';

const client = new EvoluteseClient({ provider: 'openai', model: 'gpt-4o', apiKey: process.env.OPENAI_API_KEY });
await client.init();

export const POST = createNextRoute(client);      // SSE via Web Streams
// export const POST = createNextRestRoute(client); // REST JSON
```

## Streaming

```typescript
await client.stream(
  { tenant_id: 'acme', text: 'List all customers' },
  (event) => {
    console.log(event.type, event.data);
  }
);
```

## Connectors

Register connectors at init to wire agents to real infrastructure:

```typescript
import { buildMongoConnectorFromConfig } from '@evolutese/connectors';

const client = new EvoluteseClient({ provider: 'openai', model: 'gpt-4o', apiKey: process.env.OPENAI_API_KEY });

await client.init({
  connectors: {
    mongo: await buildMongoConnectorFromConfig({
      connectionString: process.env.MONGO_URI, // omit for in-memory fallback
      dbName: 'myapp',
    }),
  },
});
```

## Programmatic agents (no YAML)

```typescript
import { EvoluteseClient, defineAgent } from '@evolutese/sdk';

const def = defineAgent('greeter')
  .name('Greeter')
  .action({ id: 'send', connector: 'mail', params: { to: '{{email}}', subject: 'Hi!', body: '{{body}}' } })
  .intent({ name: 'greet', type: 'workflow', steps: [{ id: 's1', action: 'send' }] })
  .build();

// One-shot — registered and removed automatically
const result = await client.runAgent(def, 'greet', { email: 'alice@example.com', body: 'Hello!' });

// Persistent — stays in registry for the process lifetime
client.registerAgent(def);
await client.execute({ tenant_id: 'default', intent: 'greeter.greet', values: { email: 'alice@example.com', body: 'Hello!' } });
```

## Local models (Ollama)

```typescript
const client = new EvoluteseClient({ provider: 'ollama', model: 'gemma3' });
await client.init(); // no API key required
```

## License

MIT
