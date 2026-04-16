import { useState, useEffect, useRef } from "react";
import { humanize } from "../utils/humane";

type Props = {
  messages: { role: string; text: string }[];
  onCommand: (input: string) => void;
  width?: number;
  isLoading?: boolean;
  activeTrace?: any[];
};

const ActionIcon = () => (
  <span className="text-sm">✨</span>
);



export default function CommandPanel({ messages, onCommand, width, isLoading = false, activeTrace = [] }: Props) {
  const [input, setInput] = useState("");
  const [shouldShowTrace, setShouldShowTrace] = useState(false);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    if (isLoading) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setShouldShowTrace(true);
    } else {
      // Linger for 1.5s
      timerRef.current = setTimeout(() => {
        setShouldShowTrace(false);
      }, 1500);
    }
  }, [isLoading]);

  const handleSend = () => {
    if (!input.trim()) return;
    onCommand(input.trim());
    setInput("");
  };

  return (
    <aside
      className="h-full border-l border-gray-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-sm flex flex-col rounded-l-xl shadow-sm"
      style={width ? { width } : undefined}
    >
      {/* Header */}
      <div className="border-b border-gray-200 dark:border-zinc-800 px-4 py-3 bg-gray-50/60 dark:bg-zinc-900/60 flex items-center gap-2.5 justify-start relative z-10">
        <ActionIcon />
        <h2 className="font-medium text-gray-700 dark:text-gray-200">Actions</h2>
      </div>
      {/* Chat history */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-gray-400 dark:text-gray-500 text-sm text-center mt-4">
            Your activity will appear here.
          </p>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`max-w-[85%] rounded-lg p-3 text-sm transition-all ${m.role === 'user'
              ? "bg-zinc-900 dark:bg-zinc-800 text-white shadow-sm"
              : "bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
              }`}>
              {m.text}
            </div>
          </div>
        ))}

        {/* Active Trace / Thinking Indicator */}
        {shouldShowTrace && (
          <div className={`text-left text-sm mt-2 transition-opacity duration-500 ${!isLoading ? 'opacity-70' : 'opacity-100'}`}>
            <div className="inline-block p-3 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-sm w-[90%]">
              <div className="flex items-center gap-2 mb-2 italic text-gray-500 dark:text-zinc-400">
                {isLoading ? (
                  <div className="animate-spin h-3 w-3 border-2 border-emerald-500 rounded-full border-t-transparent"></div>
                ) : (
                  <div className="h-3 w-3 flex items-center justify-center text-emerald-500 text-[10px]">✓</div>
                )}
                <span>{isLoading ? 'Thinking...' : 'Completed'}</span>
              </div>

              {(activeTrace.length > 0) && (
                <div className="space-y-2 mt-3 pt-2 border-t border-gray-100 dark:border-zinc-800">
                  {activeTrace.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs">
                      <div className="mt-0.5">
                        {step.type === 'STEP_COMPLETE' ? '✅' : '⏳'}
                      </div>
                      <div>
                        <div className="font-medium text-gray-700 dark:text-zinc-200">{humanize(step.stepId)}</div>
                        <div className="text-gray-500 dark:text-zinc-400">{step.message}</div>
                        {step.type === 'STEP_COMPLETE' && step.data && (
                          <div className="mt-1 text-[10px] text-gray-400 dark:text-zinc-500 truncate max-w-[200px] cursor-help" title={typeof step.data === 'object' ? JSON.stringify(step.data) : step.data}>
                            {typeof step.data === 'object' ? JSON.stringify(step.data).substring(0, 50) : String(step.data).substring(0, 50)}...
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Input area - compact, GPT-like */}
      <div className="border-t border-gray-100 dark:border-zinc-800 bg-gray-50/70 dark:bg-zinc-900/70 p-2 flex gap-2 items-center">
        <input
          value={input}
          onChange={(e) => setInput((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Type a task or ask anything..."
          className="flex-1 h-10 px-3 text-sm rounded-lg border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-300 dark:focus:ring-gray-600"
        />
        <button
          onClick={handleSend}
          disabled={isLoading}
          aria-label="Send"
          className="h-10 px-3 rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-600 transition disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center"
        >
          {isLoading ? (
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M22 2L11 13" />
              <path d="M22 2l-7 20-4-9-9-4 20-7z" />
            </svg>
          )}
        </button>
      </div>
    </aside>
  );
}
