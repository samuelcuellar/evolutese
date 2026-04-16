# @evolutese/sdk

Node.js SDK for integrating the Evolutese agent runtime into Express and Next.js backends.

## Installation

```bash
npm install @evolutese/sdk
```

## Express

```typescript
import express from 'express';
import { createExpressHandler, createCatalogExpressHandler } from '@evolutese/sdk';
import { defineEvoluteseConfig } from '@evolutese/sdk/config';

const config = defineEvoluteseConfig({
  llm: { provider: 'openai', apiKey: process.env.OPENAI_API_KEY },
  agentsDir: './agents'
});

const app = express();

// Mount the agent execution endpoint
app.use('/api/agent', createExpressHandler(config));

// Mount the catalog endpoint (list available agents)
app.use('/api/catalog', createCatalogExpressHandler(config));

app.listen(3000);
```

## Next.js

```typescript
// app/api/agent/route.ts
import { createNextHandler } from '@evolutese/sdk';
import { defineEvoluteseConfig } from '@evolutese/sdk/config';

const config = defineEvoluteseConfig({
  llm: { provider: 'anthropic', apiKey: process.env.ANTHROPIC_API_KEY },
  agentsDir: './agents'
});

export const POST = createNextHandler(config);
```

## Client (browser/Node)

```typescript
import { EvoluteseClient } from '@evolutese/sdk';

const client = new EvoluteseClient({ baseUrl: 'http://localhost:3000' });

const stream = await client.run('my-agent', 'greet', { name: 'Alice' });
```

## License

MIT
