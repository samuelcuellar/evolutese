import React, { useEffect, useState } from "react";
import { FileText, MessageSquare, ChevronDown, Table, Layers } from "lucide-react";

type AgentGroup = {
  id: string;
  name: string;
  intents: any[];
};

export type AgentBarProps = {
  width?: number;
  onNavigate?: (key: string, meta?: any) => void;
  onClose?: () => void;
  activeKey?: string | null;
  fetchAgents: () => Promise<AgentGroup[]>;
  logoNode?: React.ReactNode;
  brandName?: string;
};

// ... icon helpers
function IconDoc() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </svg>
  );
}

function IconChart() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M18 20V10" />
      <path d="M12 20V4" />
      <path d="M6 20v-6" />
    </svg>
  );
}

function IconRobot() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="11" width="18" height="10" rx="2" />
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7v4" />
      <line x1="8" y1="16" x2="8" y2="16" />
      <line x1="16" y1="16" x2="16" y2="16" />
    </svg>
  );
}

type MenuGroup = {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  items: {
    key: string;
    label: string;
    inputMode: 'form' | 'chat' | 'table' | 'document';
    schema?: any;
    description?: string;
  }[];
};

export function AgentBar({ width, onNavigate, onClose, activeKey, fetchAgents, logoNode, brandName = "Evolutese" }: AgentBarProps) {
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [agentGroups, setAgentGroups] = useState<MenuGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadAgents() {
      try {
        const summaries = await fetchAgents();
        const groups: MenuGroup[] = [];

        for (const summary of summaries) {
          try {
            const items = (summary.intents || []).map((intent: any) => {
              const inputMode = (intent.preferred_view || 'chat') as 'form' | 'chat' | 'table' | 'document';
              return {
                key: `${summary.id}.${intent.name}`,
                label: (intent.name || "").replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()),
                inputMode: inputMode,
                schema: intent.input_schema,
                description: intent.description
              };
            });

            if (items.length > 0) {
              let Icon = IconRobot;
              if (summary.id === "invoices") Icon = IconDoc;
              if (summary.id === "analytics") Icon = IconChart;
              
              groups.push({
                id: summary.id,
                label: summary.name,
                Icon,
                items,
              });
            }
          } catch (e) {
            console.error(`Failed to load details for ${summary.id}`, e);
          }
        }
        setAgentGroups(groups);
        setOpenGroups(new Set(groups.map(g => g.id))); // Open all by default in local mode
      } catch (err) {
        console.error("Failed to load agents", err);
      } finally {
        setLoading(false);
      }
    }
    loadAgents();
  }, [fetchAgents]);

  const toggleGroup = (id: string) => {
    const next = new Set(openGroups);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setOpenGroups(next);
  };

  return (
    <aside
      className="h-full border-r border-gray-100 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm p-4 shadow-[4px_0_24px_-4px_rgba(0,0,0,0.05)] flex flex-col"
      style={width ? { width } : undefined}
    >
      <div className="flex items-center justify-between mb-8 pl-1">
        <div className="flex items-center gap-2.5">
          <div className="bg-primary/10 p-1.5 rounded-lg text-primary">
            {logoNode || <Layers className="w-5 h-5" />}
          </div>
          <span className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">{brandName}</span>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 transition-colors"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
              <path d="M9 3v18" />
              <path d="m15 15-3-3 3-3" />
            </svg>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto mb-4 pr-1">
        <div className="flex items-center justify-between mb-3 px-2">
          <h3 className="text-xs font-semibold text-gray-400 dark:text-zinc-500 uppercase tracking-wider">Agents</h3>
          {!loading && agentGroups.length > 0 && (
            <button
              onClick={() => {
                if (openGroups.size > 0) {
                  setOpenGroups(new Set());
                } else {
                  setOpenGroups(new Set(agentGroups.map(g => g.id)));
                }
              }}
              className="p-1 rounded hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-300 transition-colors group"
              title={openGroups.size > 0 ? "Collapse all" : "Expand all"}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${openGroups.size === 0 ? '-rotate-180' : ''
                  }`}
              />
            </button>
          )}
        </div>
        {loading ? (
          <div className="px-2 py-4 text-sm text-gray-400 animate-pulse">Loading agents...</div>
        ) : (
          <div className="space-y-1.5">
            {agentGroups.map((group) => {
              const isOpen = openGroups.has(group.id);
              return (
                <div key={group.id} className="space-y-1">
                  <button
                    onClick={() => toggleGroup(group.id)}
                    className="w-full flex items-center justify-between p-2 text-sm font-medium text-gray-700 dark:text-zinc-300 rounded-lg hover:bg-gray-50 dark:hover:bg-zinc-800/50 transition-colors group"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-gray-500 dark:text-zinc-400 group-hover:text-primary transition-colors">
                        <group.Icon />
                      </span>
                      <span>{group.label}</span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-gray-400 dark:text-zinc-500 transition-transform duration-200 ${isOpen ? "" : "-rotate-180"
                        }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="ml-9 space-y-0.5 border-l border-gray-100 dark:border-zinc-800 pl-2">
                      {group.items.map((item) => {
                        let ModeIcon = MessageSquare;
                        if (item.inputMode === 'table') ModeIcon = Table;
                        if (item.inputMode === 'form' || item.inputMode === 'document') ModeIcon = FileText;

                        return (
                          <button
                            key={item.key}
                            onClick={() => onNavigate?.(item.key, {
                              inputMode: item.inputMode,
                              schema: item.schema,
                              description: item.description
                            })}
                            title={item.inputMode === 'form' || item.inputMode === 'document' ? "Form Input" : "Conversational"}
                            className={`w-full text-left px-3 py-1.5 text-sm rounded-md transition-colors flex items-center justify-between group/item ${activeKey === item.key
                              ? "bg-primary/10 text-primary font-medium"
                              : "text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-zinc-100 hover:bg-gray-50 dark:hover:bg-zinc-800"
                              }`}
                          >
                            <span>{item.label}</span>
                            <ModeIcon className={`w-3.5 h-3.5 transition-all ${activeKey === item.key ? 'opacity-100 text-primary' : 'opacity-40 group-hover/item:opacity-100 text-gray-400 dark:text-zinc-500 group-hover/item:text-gray-600 dark:group-hover/item:text-zinc-300'}`} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {!loading && agentGroups.length > 0 && (
        <div className="mt-auto border-t border-gray-100 dark:border-zinc-800 pt-4 pb-2 px-2 flex justify-between items-center text-xs text-gray-400 dark:text-zinc-500">
          <span>{agentGroups.length} Agents</span>
          <span>{agentGroups.reduce((acc, g) => acc + g.items.length, 0)} Intents</span>
        </div>
      )}
    </aside>
  );
}
