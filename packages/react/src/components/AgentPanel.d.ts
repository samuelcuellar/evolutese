import type { JSX } from "react";

export type AgentPanelContextChip = {
  label: string;
  active?: boolean;
};

export type AgentPanelFormLink = {
  label: string;
  onClick?: () => void;
};

export type AgentPanelMessage =
  | { type: "system"; text: string }
  | { type: "agent"; text: string; html?: string; streaming?: boolean; formLink?: AgentPanelFormLink }
  | { type: "user"; text: string }
  | { type: "tool"; name: string; args?: string | Record<string, unknown> }
  | { type: "result"; text: string; ok?: boolean };

export type AgentPanelProps = {
  /** Layout mode. `drawer` slides in from the right; `fullscreen` fills its container. Default: `drawer`. */
  mode?: "drawer" | "fullscreen";
  /** Controls visibility in drawer mode. Default: `true`. */
  open?: boolean;
  /** Called when the panel should close (✕ button or Ctrl+/ shortcut). */
  onClose?: () => void;
  /** Context chips shown below the header. */
  context?: AgentPanelContextChip[];
  /** Message list to render. */
  messages?: AgentPanelMessage[];
  /** Quick-action chips shown above the input. */
  suggestions?: string[];
  /** Called with the trimmed text when the user sends a message. */
  onSend?: (text: string) => void;
  /** Shows a thinking indicator at the bottom when `true`. */
  isLoading?: boolean;
  /** Provider/model label shown in the header (e.g. `"claude"`, `"gemini"`). */
  modelLabel?: string;
  /** Textarea placeholder. Default: `"Escribí un mensaje…"`. */
  placeholder?: string;
  /** Close shortcut label shown in the input hint. Default: `"Ctrl+/"`. */
  closeShortcutHint?: string;
  /** Keyboard hint text shown below the input. Default: `"Enter enviar · Shift+Enter nueva línea"`. */
  sendHint?: string;
  /** Word appended after the close shortcut hint. Default: `"cerrar"`. */
  closeLabel?: string;
  /** Voice input state. `"listening"` shows animated mic indicator. */
  micState?: "idle" | "listening" | "unsupported";
  /** Called when the user clicks the mic button. */
  onMicClick?: () => void;
  /** Voice quality indicator shown in the header. Default: `"basic"`. */
  voiceLevel?: "basic" | "premium";
  /** When `true`, the TTS bot icon pulses to indicate the agent is speaking. */
  isSpeaking?: boolean;
};

declare function AgentPanel(props: AgentPanelProps): JSX.Element;
export default AgentPanel;
