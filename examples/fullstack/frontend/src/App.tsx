import { useState, useEffect } from 'react'
import {
  EvoluteseProvider,
  DynamicViewSlot,
  CommandPanel,
  AgentBar,
  useEvoluteseAction,
} from '@evolutese/react'
import { Navbar } from './components/Navbar'

const AGENTS_ENDPOINT = 'http://localhost:4000/api/agents'

async function fetchAgents() {
  const res = await fetch(AGENTS_ENDPOINT)
  const data = await res.json()
  return data.agents || []
}

function AppContent() {
  const [view, setView] = useState<any>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [isAgentBarOpen, setIsAgentBarOpen] = useState(true)
  const [quickCommands, setQuickCommands] = useState<string[]>([])
  const [threadId] = useState(() => `thread_${Date.now()}`)

  useEffect(() => {
    fetchAgents().then((agents: any[]) => {
      const commands = agents
        .flatMap((agent: any) =>
          (agent.intents || []).flatMap((intent: any) => intent.example_commands ?? [])
        )
        .filter(Boolean)
        .slice(0, 6)
      setQuickCommands(commands)
    }).catch(() => {})
  }, [])

  const { execute: executeAction, stream: activeTrace, isPending: isLoading } = useEvoluteseAction({
    onComplete: (data: any) => {
      if (data?.question) {
        setMessages(prev => [...prev, { role: 'assistant', text: data.question }])
      }
      if (data?.view) {
        setView(data.view)
        if (data.view.message) {
          setMessages(prev => [...prev, { role: 'assistant', text: data.view.message }])
        }
      }
    },
  })

  const handleCommand = (text: string) => {
    setMessages(prev => [...prev, { role: 'user', text }])
    executeAction({ text, tenant_id: 'default', threadId })
  }

  return (
    <div className="flex h-screen w-full bg-slate-50 overflow-hidden font-sans">

      {isAgentBarOpen && (
        <div className="flex-shrink-0 z-10 shadow-[4px_0_15px_-5px_rgba(0,0,0,0.05)]">
          <AgentBar
            fetchAgents={fetchAgents}
            width={300}
            brandName="Evolutese App"
            activeKey={view?.intent}
            onNavigate={(key) => {
              const label = key.split('.').pop()?.replace(/_/g, ' ') || key
              handleCommand(label)
            }}
            onClose={() => setIsAgentBarOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col relative overflow-hidden">
        <Navbar onMenuClick={!isAgentBarOpen ? () => setIsAgentBarOpen(true) : undefined} />

        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 p-6 relative overflow-auto">
            <DynamicViewSlot
              view={view}
              onViewChange={setView}
              onQuickCommand={handleCommand}
              quickCommands={quickCommands}
              onActionComplete={(label) =>
                setMessages(prev => [...prev, { role: 'assistant', text: `${label} completed.` }])
              }
            />
          </div>

          <div className="w-96 border-l border-slate-200 bg-white flex-shrink-0 z-10 shadow-[-10px_0_15px_-5px_rgba(0,0,0,0.05)]">
            <CommandPanel
              messages={messages}
              onCommand={handleCommand}
              isLoading={isLoading}
              {...{ activeTrace } as any}
              width={384}
            />
          </div>
        </div>
      </div>

    </div>
  )
}

export default function App() {
  return (
    <EvoluteseProvider apiEndpoint="http://localhost:4000/api/assistant" tenantId="default">
      <AppContent />
    </EvoluteseProvider>
  )
}
