import { useState, useEffect, useRef, type ReactNode } from "react";
import { humanize } from "../utils/humane";
import { Send, Loader2, RotateCcw, CheckCircle2 } from "lucide-react";

export type TraceStep = {
  type: "STEP_START" | "STEP_COMPLETE" | "STEP_ERROR";
  stepId: string;
  message: string;
  data?: any;
  error?: string;
};

/**
 * A suggestion card. Can be a plain string (label only) or a rich object.
 */
export type SuggestionCard =
  | string
  | {
      /** Main label shown on the card */
      label: string;
      /** Optional secondary text shown below the label */
      description?: string;
      /**
       * Icon — any ReactNode: an emoji string, a Lucide component, an SVG, etc.
       * Defaults to nothing when omitted.
       */
      icon?: ReactNode;
      /**
       * CSS color value used as accent (icon tint + card border on hover).
       * e.g. "#4a9eff", "var(--accent)", "hsl(220,80%,60%)"
       */
      accentColor?: string;
    };

type Props = {
  messages: { role: string; text: string }[];
  onCommand: (input: string) => void;
  onClear?: () => void;
  width?: number | string;
  isLoading?: boolean;
  activeTrace?: TraceStep[];
  /** Suggestion cards shown when the chat is empty */
  suggestions?: SuggestionCard[];
  /** Custom title displayed in the header. Defaults to "Agent" */
  title?: string;
  /** Icon rendered in the header. Can be any ReactNode. Defaults to nothing. */
  headerIcon?: ReactNode;
  /** Placeholder text for the input field */
  placeholder?: string;
  /** Label shown while the agent is thinking */
  thinkingLabel?: string;
  /** Label shown when trace steps are completed */
  doneLabel?: string;
  /** Empty-state prompt shown above suggestions */
  emptyLabel?: string;
};

// ── Suggestion card normalizer ────────────────────────────────────────────────

function toCard(s: SuggestionCard): {
  label: string;
  description?: string;
  icon?: ReactNode;
  accentColor?: string;
} {
  if (typeof s === "string") return { label: s };
  return s;
}

// ── Trace panel ───────────────────────────────────────────────────────────────

function TracePanel({
  isLoading,
  activeTrace,
  thinkingLabel,
  doneLabel,
}: {
  isLoading: boolean;
  activeTrace: TraceStep[];
  thinkingLabel: string;
  doneLabel: string;
}) {
  return (
    <div className="pt-2">
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 p-3 space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 pb-2 border-b border-zinc-100 dark:border-zinc-800">
          {isLoading ? (
            <Loader2 className="w-3 h-3 animate-spin" style={{ color: "currentColor" }} />
          ) : (
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
          )}
          <span>{isLoading ? thinkingLabel : doneLabel}</span>
        </div>
        {activeTrace.length > 0 && (
          <div className="space-y-3">
            {activeTrace.map((step, idx) => (
              <div key={idx} className="flex gap-3">
                <div className="mt-0.5 text-sm">{step.type === "STEP_COMPLETE" ? "✅" : "⏳"}</div>
                <div className="flex-1 space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    {humanize(step.stepId)}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{step.message}</div>
                  {step.type === "STEP_COMPLETE" && step.data && (
                    <div
                      className="mt-1 text-[10px] text-zinc-400 dark:text-zinc-500 truncate cursor-help"
                      title={typeof step.data === "object" ? JSON.stringify(step.data) : String(step.data)}
                    >
                      {typeof step.data === "object"
                        ? JSON.stringify(step.data).substring(0, 60)
                        : String(step.data).substring(0, 60)}
                      …
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── SuggestionGrid ────────────────────────────────────────────────────────────

function SuggestionGrid({
  suggestions,
  onSelect,
}: {
  suggestions: SuggestionCard[];
  onSelect: (label: string) => void;
}) {
  const cards = suggestions.map(toCard);
  const hasRich = cards.some((c) => c.icon || c.description || c.accentColor);

  if (!hasRich) {
    // Compact list style (backward-compat for plain strings)
    return (
      <div className="grid grid-cols-1 gap-1.5 w-full max-w-xs mt-4">
        {cards.map((card) => (
          <button
            key={card.label}
            onClick={() => onSelect(card.label)}
            className="text-left px-3 py-2 text-xs border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-all"
          >
            {card.label}
          </button>
        ))}
      </div>
    );
  }

  // Rich card grid
  return (
    <div className="grid grid-cols-2 gap-2 w-full max-w-sm mt-5">
      {cards.map((card) => (
        <button
          key={card.label}
          onClick={() => onSelect(card.label)}
          style={card.accentColor ? ({ "--card-accent": card.accentColor } as React.CSSProperties) : undefined}
          className="
            group relative text-left rounded-xl
            border border-zinc-200 dark:border-zinc-800
            bg-white dark:bg-zinc-900
            p-3 flex flex-col gap-2
            hover:border-[var(--card-accent,_theme(colors.zinc.400))]
            hover:shadow-sm
            transition-all
          "
        >
          {card.icon && (
            <span
              className="text-base flex items-center justify-start"
              style={{ color: card.accentColor }}
            >
              {card.icon}
            </span>
          )}
          <span className="text-xs font-medium text-zinc-800 dark:text-zinc-100 leading-snug">
            {card.label}
          </span>
          {card.description && (
            <span className="text-[10px] text-zinc-500 dark:text-zinc-500 leading-snug">
              {card.description}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// ── CommandPanel ──────────────────────────────────────────────────────────────

export default function CommandPanel({
  messages,
  onCommand,
  onClear,
  width,
  isLoading = false,
  activeTrace = [],
  suggestions = [],
  title = "Agent",
  headerIcon,
  placeholder = "Type a task or ask anything…",
  thinkingLabel = "Thinking…",
  doneLabel = "Steps completed",
  emptyLabel = "How can I help you?",
}: Props) {
  const [input, setInput] = useState("");
  const [shouldShowTrace, setShouldShowTrace] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLoading) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setShouldShowTrace(true);
    } else {
      timerRef.current = setTimeout(() => setShouldShowTrace(false), 3000);
    }
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [isLoading]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, activeTrace]);

  const handleSend = () => {
    if (!input.trim() || isLoading) return;
    onCommand(input.trim());
    setInput("");
  };

  return (
    <aside
      className="h-full flex flex-col bg-white dark:bg-zinc-950"
      style={width ? { width } : undefined}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 flex-shrink-0">
        <div className="flex items-center gap-2">
          {headerIcon && (
            <span className="flex items-center justify-center w-4 h-4">{headerIcon}</span>
          )}
          <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{title}</h2>
        </div>
        {onClear && messages.length > 0 && (
          <button
            onClick={onClear}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Clear chat"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Messages & Trace */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Empty state */}
        {messages.length === 0 && !isLoading && (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mb-1">{emptyLabel}</p>
            {suggestions.length > 0 && (
              <SuggestionGrid suggestions={suggestions} onSelect={onCommand} />
            )}
          </div>
        )}

        {/* Messages */}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                m.role === "user"
                  ? "bg-zinc-900 dark:bg-zinc-800 text-white"
                  : "bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800"
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}

        {/* Trace panel */}
        {shouldShowTrace && (
          <TracePanel
            isLoading={isLoading}
            activeTrace={activeTrace}
            thinkingLabel={thinkingLabel}
            doneLabel={doneLabel}
          />
        )}
      </div>

      {/* Input */}
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 flex-shrink-0">
        <div className="relative">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); handleSend(); }
            }}
            placeholder={placeholder}
            disabled={isLoading}
            className="w-full h-11 pl-4 pr-12 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400/20 transition-all disabled:opacity-50"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className="absolute right-1.5 top-1.5 h-8 w-8 flex items-center justify-center rounded-lg bg-zinc-900 dark:bg-zinc-700 text-white disabled:opacity-40 transition-opacity"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
