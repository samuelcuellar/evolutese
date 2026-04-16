import { useEffect, useState } from "react";

export interface SuggestionChip {
    /** Intent ID (fully qualified, e.g. "invoice.draft_invoice") */
    intentId: string;
    /** Display label */
    label: string;
    /** Optional short description shown as tooltip */
    description?: string;
}

export interface SuccessCardProps {
    /** Label of the completed action, e.g. "Finalize Invoice" */
    actionLabel: string;
    /** Result values — scalar fields are auto-rendered as a stats grid */
    values: Record<string, any>;
    /** Suggestion chips: other available intents from the same agent */
    suggestions?: SuggestionChip[];
    /** Called when a suggestion chip is clicked */
    onSuggestion?: (intentId: string) => void;
}

/** snake_case / camelCase → "Title Case" */
function formatKey(key: string): string {
    return key
        .replace(/_/g, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Extract up to `max` scalar (non-object, non-array) entries from values */
function extractStats(values: Record<string, any>, max = 6) {
    return Object.entries(values)
        .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object" && !Array.isArray(v))
        .slice(0, max)
        .map(([key, value]) => ({ label: formatKey(key), value: String(value) }));
}

function CheckCircleIcon({ className }: { className?: string }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
    );
}

function ArrowRightIcon({ className }: { className?: string }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
        </svg>
    );
}

export function SuccessCard({ actionLabel, values, suggestions, onSuggestion }: SuccessCardProps) {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const t = setTimeout(() => setVisible(true), 20);
        return () => clearTimeout(t);
    }, []);

    const stats = extractStats(values);

    return (
        <div
            style={{
                opacity: visible ? 1 : 0,
                transform: visible ? "scale(1) translateY(0)" : "scale(0.97) translateY(8px)",
                transition: "opacity 0.3s ease, transform 0.3s ease",
            }}
            className="mx-auto w-full max-w-2xl"
        >
            {/* Header */}
            <div className="rounded-2xl border border-zinc-200 bg-white px-7 py-6 shadow-sm dark:border-zinc-700/60 dark:bg-zinc-900">
                <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                        <CheckCircleIcon className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">{actionLabel}</p>
                        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Completed successfully</h2>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400">The action was executed and all steps passed.</p>
                    </div>
                </div>
            </div>

            {/* Stats grid — auto-derived from scalar result values */}
            {stats.length > 0 && (
                <div
                    className={`mt-3 grid gap-3 ${stats.length <= 2
                        ? "grid-cols-2"
                        : stats.length <= 4
                            ? "grid-cols-2 sm:grid-cols-4"
                            : "grid-cols-2 sm:grid-cols-3"
                        }`}
                >
                    {stats.map((stat) => (
                        <div
                            key={stat.label}
                            className="rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-700/60 dark:bg-zinc-900"
                        >
                            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{stat.label}</p>
                            <p className="mt-1 truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">{stat.value}</p>
                        </div>
                    ))}
                </div>
            )}

            {/* Suggestion chips — Gemini style */}
            {suggestions && suggestions.length > 0 && (
                <div className="mt-5">
                    <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">What would you like to do next?</p>
                    <div className="flex flex-wrap gap-2">
                        {suggestions.map((chip) => (
                            <button
                                key={chip.intentId}
                                type="button"
                                title={chip.description}
                                onClick={() => onSuggestion?.(chip.intentId)}
                                className="group inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-all hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
                            >
                                {chip.label}
                                <ArrowRightIcon className="h-3.5 w-3.5 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default SuccessCard;
