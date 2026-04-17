# @evolutese/react

React components and hooks for building agent-powered UIs with the Evolutese runtime.

## Installation

```bash
npm install @evolutese/react
```

## Setup

```tsx
import { EvoluteseProvider } from '@evolutese/react';

export default function App() {
  return (
    <EvoluteseProvider
      apiEndpoint="http://localhost:4000/api/assistant"
      tenantId="default"
    >
      <YourApp />
    </EvoluteseProvider>
  );
}
```

## Hooks

### `useEvoluteseAction`

Primary hook for executing agent intents with SSE streaming:

```tsx
import { useEvoluteseAction } from '@evolutese/react';

function MyComponent() {
  const { execute, isPending, stream, data, error } = useEvoluteseAction({
    onComplete: (result) => console.log('done', result),
    onError:    (err)    => console.error(err),
  });

  return (
    <button onClick={() => execute({ text: 'Create a task', tenant_id: 'default' })}>
      {isPending ? 'Running…' : 'Run'}
    </button>
  );
}
```

### `useAgent`

Lower-level hook with full message history and event log:

```tsx
import { useAgent } from '@evolutese/react';

const { state, status, send, reset } = useAgent({
  endpoint: 'http://localhost:4000/api/assistant',
  tenantId: 'default',
  onComplete: (data) => console.log(data),
});

await send({ text: 'List all tasks' });
// state.messages — chat history
// state.events   — raw SSE events
// status         — 'idle' | 'running' | 'streaming' | 'error'
```

## Components

### `AgentBar`

Left sidebar showing all agents and their intents. Fetches from `GET /api/agents`.

```tsx
<AgentBar
  fetchAgents={async () => (await fetch('/api/agents')).json().then(d => d.agents)}
  brandName="My App"
  width={300}
  activeKey={view?.intent}             // highlights current intent
  onNavigate={(key) => handleCommand(key)}
  onClose={() => setOpen(false)}
/>
```

### `CommandPanel`

Chat panel — input field + message history + streaming trace.

```tsx
<CommandPanel
  messages={messages}
  onCommand={(text) => execute({ text, tenant_id: 'default' })}
  isLoading={isPending}
  width={384}
/>
```

### `DynamicViewSlot`

Center content area. Auto-renders the correct view type (table, form, document) based on the agent response.

```tsx
<DynamicViewSlot
  view={view}
  onViewChange={setView}
  onQuickCommand={handleCommand}
  quickCommands={['Create a task', 'List tasks']}
/>
```

## Full layout

```tsx
<EvoluteseProvider apiEndpoint="http://localhost:4000/api/assistant" tenantId="default">
  <div className="flex h-screen">
    <AgentBar fetchAgents={fetchAgents} brandName="My App" onNavigate={handleCommand} />
    <div className="flex-1">
      <DynamicViewSlot view={view} onViewChange={setView} onQuickCommand={handleCommand} />
    </div>
    <CommandPanel messages={messages} onCommand={handleCommand} isLoading={isPending} />
  </div>
</EvoluteseProvider>
```

## License

MIT
