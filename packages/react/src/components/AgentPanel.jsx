import { useState, useRef, useEffect, useCallback } from "react";

// ── Global styles (injected once) ─────────────────────────────────────────────

const PANEL_CSS = `
@keyframes _ap_dot{0%,80%,100%{opacity:.2;transform:scale(.75)}40%{opacity:1;transform:scale(1)}}
._ap_dot{animation:_ap_dot 1.4s ease-in-out infinite}
@keyframes _ap_blink{0%,100%{opacity:1}50%{opacity:0}}
._ap_cursor::after{content:"▋";display:inline;opacity:1;animation:_ap_blink .8s steps(1) infinite}
._ap_ta::placeholder{color:var(--text-muted,#444)}
._ap_scroll::-webkit-scrollbar{width:3px}
._ap_scroll::-webkit-scrollbar-track{background:transparent}
._ap_scroll::-webkit-scrollbar-thumb{background:var(--surface3,#242424);border-radius:4px}
._ap_ctx::-webkit-scrollbar{display:none}
._ap_suggestion{
  padding:4px 10px;border-radius:20px;font-size:11px;
  background:var(--surface,#161616);border:1px solid var(--border,#2a2a2a);
  color:var(--text-dim,#888);cursor:pointer;font-family:inherit;
  transition:border-color .15s,color .15s;
}
._ap_suggestion:hover{border-color:var(--accent,#4a9eff);color:var(--accent,#4a9eff)}
._ap_close{
  width:24px;height:24px;display:flex;align-items:center;justify-content:center;
  background:none;border:none;cursor:pointer;color:var(--text-dim,#888);
  border-radius:4px;font-size:12px;transition:color .15s,background .15s;
}
._ap_close:hover{color:var(--text,#e8e8e8);background:var(--surface2,#1e1e1e)}
._ap_send{
  width:28px;height:28px;flex-shrink:0;display:flex;align-items:center;justify-content:center;
  border:none;border-radius:6px;font-size:15px;font-weight:700;
  transition:background .15s,color .15s;
}
._ap_mic{
  width:28px;height:28px;flex-shrink:0;display:flex;align-items:center;justify-content:center;
  border:none;border-radius:6px;font-size:14px;background:none;
  transition:color .15s,background .15s;cursor:pointer;
}
._ap_mic:hover{background:var(--surface3,#242424)}
@keyframes _ap_pulse{0%,100%{opacity:1}50%{opacity:.4}}
._ap_mic_listening{animation:_ap_pulse .9s ease-in-out infinite;color:var(--red,#ff5f57)!important}
@keyframes _ap_speak{0%,100%{opacity:1;filter:drop-shadow(0 0 5px currentColor)}50%{opacity:.3;filter:none}}
._ap_speaking{animation:_ap_speak 1.6s ease-in-out infinite}
._ap_wrap:focus-within{border-color:var(--accent,#4a9eff)!important}
._ap_form_link{
  display:flex;align-items:center;justify-content:space-between;
  padding:7px 12px;background:var(--surface2,#1e1e1e);
  border:1px solid var(--border,#2a2a2a);border-radius:6px;
  color:var(--accent,#4a9eff);font-size:12px;text-align:left;
  font-family:inherit;transition:border-color .15s,background .15s;
}
._ap_form_link:hover{border-color:var(--accent,#4a9eff);background:var(--accent-dim,#1a3a5c)}
`;

function injectStyles() {
  if (typeof document === "undefined") return;
  if (!document.getElementById("_ap_styles")) {
    const el = document.createElement("style");
    el.id = "_ap_styles";
    el.textContent = PANEL_CSS;
    document.head.appendChild(el);
  }
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SystemMsg({ text }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 12,
      padding: "6px 0", color: "var(--text-muted,#444)",
    }}>
      <div style={{ flex: 1, height: 1, background: "var(--border,#2a2a2a)" }} />
      <span style={{
        fontSize: 11, whiteSpace: "nowrap",
        fontFamily: "var(--mono,monospace)",
      }}>
        {text}
      </span>
      <div style={{ flex: 1, height: 1, background: "var(--border,#2a2a2a)" }} />
    </div>
  );
}

/** Agent message bubble with optional blinking cursor and form-link card. */
function AgentMsg({ text, html, streaming, formLink }) {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
      {/* Avatar */}
      <div style={{
        width: 24, height: 24, flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 12, color: "var(--accent,#4a9eff)",
        background: "var(--surface,#161616)",
        border: "1px solid var(--border,#2a2a2a)",
        borderRadius: 6,
      }}>
        ✦
      </div>

      {/* Bubble + optional form link */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: "84%" }}>
        <div style={{
          background: "var(--surface,#161616)",
          border: "1px solid var(--border,#2a2a2a)",
          borderRadius: "0 8px 8px 8px",
          padding: "8px 12px",
          fontSize: 13,
          lineHeight: 1.55,
          color: "var(--text,#e8e8e8)",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}>
          {html
            ? <span dangerouslySetInnerHTML={{ __html: html }} />
            : <>{text}{streaming && <span className="_ap_cursor" />}</>}
        </div>

        {formLink && (
          <button
            className="_ap_form_link"
            onClick={formLink.onClick}
            style={{ cursor: formLink.onClick ? "pointer" : "default" }}
          >
            <span>{formLink.label}</span>
            <span style={{ fontSize: 16, opacity: 0.6 }}>↖</span>
          </button>
        )}
      </div>
    </div>
  );
}

function UserMsg({ text }) {
  return (
    <div style={{ display: "flex", justifyContent: "flex-end" }}>
      <div style={{
        background: "var(--surface2,#1e1e1e)",
        border: "1px solid var(--border,#2a2a2a)",
        borderRadius: "8px 0 8px 8px",
        padding: "8px 12px",
        fontSize: 13,
        lineHeight: 1.55,
        color: "var(--text,#e8e8e8)",
        maxWidth: "84%",
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      }}>
        {text}
      </div>
    </div>
  );
}

function ToolMsg({ name, args }) {
  const argsStr =
    args == null ? "" : typeof args === "object" ? JSON.stringify(args) : String(args);
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
      <div style={{ width: 24, flexShrink: 0 }} />
      <div
        title={argsStr}
        style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "4px 10px",
          border: "1px solid var(--border,#2a2a2a)",
          borderRadius: 5,
          fontSize: 11,
          fontFamily: "var(--mono,'IBM Plex Mono',monospace)",
          overflow: "hidden",
          maxWidth: "100%",
          minWidth: 0,
        }}
      >
        <span style={{ color: "var(--accent,#4a9eff)", flexShrink: 0 }}>{name}</span>
        {argsStr && (
          <span style={{
            color: "var(--text-muted,#444)",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {argsStr}
          </span>
        )}
      </div>
    </div>
  );
}

function ResultMsg({ text, ok = true }) {
  const color = ok ? "var(--green,#3ddc97)" : "var(--red,#ff5f57)";
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
      <div style={{ width: 24, flexShrink: 0 }} />
      <div style={{
        padding: "3px 0 3px 9px",
        borderLeft: `2px solid ${color}`,
        fontSize: 11,
        fontFamily: "var(--mono,'IBM Plex Mono',monospace)",
        color,
        lineHeight: 1.5,
        wordBreak: "break-word",
      }}>
        {text}
      </div>
    </div>
  );
}

function ThinkingDots() {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "4px 0" }}>
      <div style={{ width: 24, flexShrink: 0 }} />
      <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="_ap_dot"
            style={{
              width: 5, height: 5, borderRadius: "50%",
              background: "var(--text-muted,#444)",
              animationDelay: `${i * 0.18}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ── AgentPanel ────────────────────────────────────────────────────────────────

/**
 * Context-aware agent chat panel for the Evolutese desktop runtime.
 * Mounts as a right-side drawer or a full-height panel.
 *
 * @param {{
 *   mode?:            'drawer' | 'fullscreen'
 *   open?:            boolean
 *   onClose?:         () => void
 *   context?:         Array<{ label: string; active?: boolean }>
 *   messages?:        Array<
 *     | { type: 'system';  text: string }
 *     | { type: 'agent';   text: string; html?: string; streaming?: boolean;
 *                          formLink?: { label: string; onClick?: () => void } }
 *     | { type: 'user';    text: string }
 *     | { type: 'tool';    name: string; args?: string | object }
 *     | { type: 'result';  text: string; ok?: boolean }
 *   >
 *   suggestions?:     string[]
 *   onSend?:          (text: string) => void
 *   isLoading?:       boolean
 *   modelLabel?:      string
 *   placeholder?:     string
 *   closeShortcutHint?: string
 * }} props
 */
export default function AgentPanel({
  mode = "drawer",
  open = true,
  onClose,
  context = [],
  messages = [],
  suggestions = [],
  onSend,
  isLoading = false,
  modelLabel = "ai",
  placeholder = "Escribí un mensaje…",
  closeShortcutHint = "Ctrl+/",
  sendHint = "Enter enviar · Shift+Enter nueva línea",
  closeLabel = "cerrar",
  micState = "unsupported",
  onMicClick,
  voiceLevel = "basic",
  isSpeaking = false,
}) {
  const [input, setInput] = useState("");
  const textareaRef = useRef(null);
  const scrollRef = useRef(null);

  // Inject animation styles on first mount
  useEffect(() => { injectStyles(); }, []);

  // Auto-scroll messages area
  useEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, isLoading]);

  // Global Ctrl+/ close shortcut
  useEffect(() => {
    if (!onClose) return;
    const handler = (e) => {
      if (e.ctrlKey && e.key === "/") { e.preventDefault(); onClose(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const resizeTextarea = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
  }, []);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSend?.(trimmed);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  }, [input, isLoading, onSend]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }, [handleSend]);

  const handleChange = useCallback((e) => {
    setInput(e.target.value);
    resizeTextarea();
  }, [resizeTextarea]);

  const isDrawer = mode === "drawer";
  const canSend = !!input.trim() && !isLoading;

  return (
    <div
      style={{
        position: isDrawer ? "absolute" : "relative",
        ...(isDrawer && { top: 0, right: 0, bottom: 0 }),
        width: isDrawer ? 360 : "100%",
        height: isDrawer ? undefined : "100%",
        transform: isDrawer ? (open ? "translateX(0)" : "translateX(100%)") : undefined,
        transition: isDrawer ? "transform 0.25s cubic-bezier(0.4,0,0.2,1)" : undefined,
        display: "flex",
        flexDirection: "column",
        background: "var(--bg,#0f0f0f)",
        borderLeft: isDrawer ? "1px solid var(--border,#2a2a2a)" : "none",
        zIndex: isDrawer ? 10 : undefined,
        fontFamily: "var(--sans,'IBM Plex Sans',sans-serif)",
        fontSize: 13,
        color: "var(--text,#e8e8e8)",
        overflow: "hidden",
      }}
    >
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 14px",
        height: 46,
        borderBottom: "1px solid var(--border,#2a2a2a)",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ color: "var(--accent,#4a9eff)", fontSize: 14, lineHeight: 1 }}>✦</span>
          <span style={{ fontWeight: 500, fontSize: 13 }}>Assistant</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* TTS indicator — bot speaking SVG */}
          <span
            title={voiceLevel === "premium" ? "ElevenLabs TTS — voz neural activa" : "Voz del sistema — ElevenLabs no configurado"}
            className={isSpeaking ? "_ap_speaking" : ""}
            style={{ display: "flex", alignItems: "center" }}
          >
          <svg
            width="14" height="14" viewBox="0 0 16 16" fill="none"
            style={{
              display: "block",
              opacity: voiceLevel === "premium" ? 1 : 0.25,
              color: voiceLevel === "premium" ? "var(--purple,#a78bfa)" : "var(--text-dim,#888)",
              flexShrink: 0,
            }}
          >
            {/* antennas — symmetrical, same angle outward */}
            <line x1="4.5" y1="3" x2="3.5" y2="1.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="3.5" cy="1.2" r="0.8" fill="currentColor" />
            <line x1="7.5" y1="3" x2="8.5" y2="1.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="8.5" cy="1.2" r="0.8" fill="currentColor" />
            {/* bot head */}
            <rect x="2" y="3" width="9" height="8" rx="2" stroke="currentColor" strokeWidth="1.2" />
            {/* eyes */}
            <circle cx="5" cy="7" r="1" fill="currentColor" />
            <circle cx="8" cy="7" r="1" fill="currentColor" />
            {/* sound waves */}
            <path d="M12.5 5.5 C13.5 6.5 13.5 8.5 12.5 9.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M14 4.5 C15.5 6 15.5 9 14 10.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
          </span>

          {/* Model + live dot */}
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            fontSize: 11,
            color: "var(--text-dim,#888)",
            fontFamily: "var(--mono,monospace)",
          }}>
            <div style={{
              width: 6, height: 6, borderRadius: "50%",
              background: isLoading ? "var(--yellow,#f5a623)" : "var(--green,#3ddc97)",
              boxShadow: isLoading
                ? "0 0 5px var(--yellow,#f5a623)"
                : "0 0 5px var(--green,#3ddc97)",
              transition: "background 0.3s, box-shadow 0.3s",
            }} />
            <span>{modelLabel}</span>
          </div>

          {onClose && (
            <button className="_ap_close" onClick={onClose} aria-label="Cerrar" title="Cerrar (Ctrl+/)">
              ✕
            </button>
          )}
        </div>
      </div>

      {/* ── Context bar ────────────────────────────────────────────────── */}
      {context.length > 0 && (
        <div
          className="_ap_ctx"
          style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "7px 14px",
            borderBottom: "1px solid var(--border,#2a2a2a)",
            flexShrink: 0,
            overflowX: "auto",
          }}
        >
          <span style={{
            fontSize: 10, fontFamily: "var(--mono,monospace)",
            color: "var(--text-muted,#444)", flexShrink: 0,
            textTransform: "uppercase", letterSpacing: "0.07em",
          }}>
            Context
          </span>
          {context.map((chip, i) => (
            <div
              key={i}
              style={{
                padding: "2px 10px",
                borderRadius: 20,
                fontSize: 11,
                fontWeight: 500,
                whiteSpace: "nowrap",
                flexShrink: 0,
                background: chip.active !== false
                  ? "var(--accent-dim,#1a3a5c)"
                  : "var(--surface2,#1e1e1e)",
                border: `1px solid ${chip.active !== false
                  ? "var(--accent,#4a9eff)"
                  : "var(--border,#2a2a2a)"}`,
                color: chip.active !== false
                  ? "var(--accent,#4a9eff)"
                  : "var(--text-dim,#888)",
              }}
            >
              {chip.label}
            </div>
          ))}
        </div>
      )}

      {/* ── Messages ───────────────────────────────────────────────────── */}
      <div
        ref={scrollRef}
        className="_ap_scroll"
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "14px 14px 8px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        {messages.length === 0 && !isLoading && (
          <div style={{
            flex: 1, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center",
            color: "var(--text-muted,#444)",
            padding: "40px 20px",
            gap: 8,
          }}>
            <span style={{ fontSize: 22, color: "var(--accent,#4a9eff)", opacity: 0.4 }}>✦</span>
            <span style={{ fontSize: 12 }}>Listo para ayudarte</span>
          </div>
        )}

        {messages.map((msg, i) => {
          switch (msg.type) {
            case "system": return <SystemMsg key={i} text={msg.text} />;
            case "agent":  return <AgentMsg  key={i} text={msg.text} html={msg.html} streaming={msg.streaming} formLink={msg.formLink} />;
            case "user":   return <UserMsg   key={i} text={msg.text} />;
            case "tool":   return <ToolMsg   key={i} name={msg.name} args={msg.args} />;
            case "result": return <ResultMsg key={i} text={msg.text} ok={msg.ok} />;
            default:       return null;
          }
        })}

        {isLoading && <ThinkingDots />}
      </div>

      {/* ── Suggestions ────────────────────────────────────────────────── */}
      {suggestions.length > 0 && (
        <div style={{
          padding: "8px 14px 10px",
          borderTop: "1px solid var(--border,#2a2a2a)",
          flexShrink: 0,
        }}>
          <div style={{
            fontSize: 10, fontFamily: "var(--mono,monospace)",
            color: "var(--text-muted,#444)",
            textTransform: "uppercase", letterSpacing: "0.07em",
            marginBottom: 7,
          }}>
            Try
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {suggestions.map((s, i) => (
              <button
                key={i}
                className="_ap_suggestion"
                onClick={() => onSend?.(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Input area ─────────────────────────────────────────────────── */}
      <div style={{
        padding: "10px 14px 13px",
        borderTop: "1px solid var(--border,#2a2a2a)",
        background: "var(--surface,#161616)",
        flexShrink: 0,
      }}>
        <div
          className="_ap_wrap"
          style={{
            display: "flex", alignItems: "flex-end", gap: 8,
            background: "var(--surface2,#1e1e1e)",
            border: "1px solid var(--border,#2a2a2a)",
            borderRadius: 8,
            padding: "8px 8px 8px 12px",
            transition: "border-color 0.15s",
          }}
        >
          <textarea
            ref={textareaRef}
            className="_ap_ta"
            value={input}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            rows={1}
            disabled={isLoading}
            style={{
              flex: 1,
              background: "none",
              border: "none",
              outline: "none",
              resize: "none",
              fontSize: 13,
              color: "var(--text,#e8e8e8)",
              lineHeight: 1.55,
              fontFamily: "var(--sans,'IBM Plex Sans',sans-serif)",
              minHeight: 20,
              maxHeight: 120,
              overflowY: "auto",
              caretColor: "var(--accent,#4a9eff)",
              scrollbarWidth: "none",
            }}
          />
          {micState !== "unsupported" && (
            <button
              className={`_ap_mic${micState === "listening" ? " _ap_mic_listening" : ""}`}
              onClick={onMicClick}
              aria-label={micState === "listening" ? "Detener grabación" : "Hablar con el asistente"}
              title={micState === "listening" ? "Grabando… (clic para detener)" : "Hablar con el asistente"}
              style={{ color: micState === "listening" ? "var(--red,#ff5f57)" : "var(--text-dim,#888)" }}
            >
              {micState === "listening" ? "⏹" : "🎙"}
            </button>
          )}
          <button
            className="_ap_send"
            onClick={handleSend}
            disabled={!canSend}
            aria-label="Enviar"
            style={{
              background: canSend ? "var(--accent,#4a9eff)" : "var(--surface3,#242424)",
              cursor: canSend ? "pointer" : "default",
              color: canSend ? "#fff" : "var(--text-muted,#444)",
            }}
          >
            ↑
          </button>
        </div>

        <div style={{
          marginTop: 5,
          fontSize: 10,
          color: "var(--text-muted,#444)",
          fontFamily: "var(--mono,monospace)",
        }}>
          {sendHint}
          {onClose && ` · ${closeShortcutHint} ${closeLabel}`}
        </div>
      </div>
    </div>
  );
}
