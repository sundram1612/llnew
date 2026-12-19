"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Sparkles,
  X,
  Send,
  ArrowRight,
  RotateCcw,
  Bot,
} from "lucide-react";
import type {
  AssistantContext,
  AssistantHighlight,
  AssistantReply,
} from "@/lib/assistant/engine";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  intent?: string;
  confidence?: number;
  uncertain?: boolean;
  highlights?: AssistantHighlight[];
  suggestions?: string[];
  action?: { label: string; href: string };
}

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Hi! I'm **Ask StudySpot** — your live 24/7 library assistant. Ask me about vacant seats, quietest study hours, specific seats (like `B-02`), or your active shift.",
  suggestions: [
    "Any Boys seat free at 9 PM?",
    "When is it least crowded?",
    "Show my current shift",
    "How do I cancel a booking?",
  ],
};

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <p key={lineIdx} className={lineIdx > 0 ? "mt-1.5" : ""}>
        {parts.map((part, idx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={idx} className="font-semibold text-white">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith("`") && part.endsWith("`")) {
            return (
              <code
                key={idx}
                className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[11px] font-mono text-sky-300"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <span key={idx}>{part}</span>;
        })}
      </p>
    );
  });
}

function getToneClass(tone?: AssistantHighlight["tone"]) {
  switch (tone) {
    case "emerald":
      return "bg-emerald-500/10 text-emerald-300 border-emerald-500/25";
    case "sky":
      return "bg-sky-500/10 text-sky-300 border-sky-500/25";
    case "rose":
      return "bg-rose-500/10 text-rose-300 border-rose-500/25";
    case "amber":
      return "bg-amber-500/10 text-amber-300 border-amber-500/25";
    default:
      return "bg-indigo-500/10 text-indigo-300 border-indigo-500/25";
  }
}

export default function AskStudySpot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [context, setContext] = useState<AssistantContext | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 180);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const sendQuery = async (rawText: string) => {
    const query = rawText.trim();
    if (!query || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: query,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, context }),
      });
      const data: AssistantReply = await res.json();
      setContext(data.context ?? null);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.message || "Here's what I found.",
          intent: data.intent,
          confidence: data.confidence,
          uncertain: data.uncertain,
          highlights: data.highlights,
          suggestions: data.suggestions,
          action: data.action,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: "I couldn't reach live occupancy data right now. Please try again in a second.",
          suggestions: ["Any Boys seat free now?", "When is it least crowded?"],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuery(input);
  };

  const resetChat = () => {
    setMessages([WELCOME_MESSAGE]);
    setContext(null);
    setInput("");
  };

  return (
    <div className="fixed bottom-5 right-5 z-[90] flex flex-col items-end gap-3 pointer-events-none">
      {/* Expandable Chat Drawer */}
      <div
        className={`w-[calc(100vw-2.5rem)] sm:w-[390px] h-[520px] max-h-[75vh] rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden origin-bottom-right transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open
            ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
            : "opacity-0 scale-95 translate-y-4 pointer-events-none hidden"
        }`}
        role="dialog"
        aria-label="Ask StudySpot Assistant"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-sky-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 relative">
              <Sparkles className="h-4.5 w-4.5 text-white" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 border-2 border-slate-900" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">Ask StudySpot</h3>
              <p className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                <span>Live DB Intelligence</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={resetChat}
              title="Reset conversation"
              aria-label="Reset conversation"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              title="Close assistant"
              aria-label="Close assistant"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Message List */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              {msg.role === "assistant" && (
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  <Bot className="h-3 w-3 text-indigo-400" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    StudySpot ML
                  </span>
                  {typeof msg.confidence === "number" && msg.confidence > 0 && msg.intent && (
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                        msg.uncertain
                          ? "bg-amber-500/10 border-amber-500/25 text-amber-300"
                          : "bg-indigo-500/10 border-indigo-500/20 text-indigo-300"
                      }`}
                    >
                      {msg.uncertain ? "clarify" : msg.intent.replace(/_/g, " ")} • {Math.round(msg.confidence * 100)}%
                    </span>
                  )}
                </div>
              )}

              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white rounded-br-sm shadow-md shadow-indigo-600/20"
                    : "bg-slate-950/70 border border-slate-800 text-slate-300 rounded-bl-sm"
                }`}
              >
                {msg.role === "assistant" ? renderFormattedText(msg.text) : msg.text}

                {/* Metric Highlights */}
                {msg.highlights && msg.highlights.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-slate-800/80">
                    {msg.highlights.map((h, i) => (
                      <span
                        key={i}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-medium ${getToneClass(
                          h.tone
                        )}`}
                      >
                        <span className="opacity-75">{h.label}:</span>
                        <strong className="font-mono font-bold">{h.value}</strong>
                      </span>
                    ))}
                  </div>
                )}

                {/* Action Link */}
                {msg.action && (
                  <div className="mt-2.5">
                    <Link
                      href={msg.action.href}
                      onClick={() => setOpen(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition"
                    >
                      <span>{msg.action.label}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                )}
              </div>

              {/* Follow-up Suggestion Chips */}
              {msg.suggestions && msg.suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {msg.suggestions.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => sendQuery(sug)}
                      disabled={loading}
                      className="px-2.5 py-1 rounded-full bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white transition disabled:opacity-50"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-start gap-2">
              <div className="rounded-2xl rounded-bl-sm bg-slate-950/70 border border-slate-800 px-3.5 py-3 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-bounce [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-bounce" />
              </div>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="p-3 border-t border-slate-800 bg-slate-950/60 flex items-center gap-2 shrink-0"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about seats, peak hours, or shifts..."
            className="flex-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="h-9 w-9 shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white flex items-center justify-center shadow-lg shadow-indigo-600/25 transition"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close Ask StudySpot assistant" : "Open Ask StudySpot assistant"}
        className="pointer-events-auto group flex items-center gap-2.5 pl-3.5 pr-4 py-2.5 rounded-full bg-gradient-to-tr from-indigo-600 to-sky-500 hover:from-indigo-500 hover:to-sky-400 text-white text-xs font-bold shadow-xl shadow-indigo-600/35 transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] border border-white/15"
      >
        <span className="relative flex items-center justify-center">
          {open ? (
            <X className="h-4 w-4 text-white" />
          ) : (
            <Sparkles className="h-4 w-4 text-white transition-transform duration-300 group-hover:rotate-12" />
          )}
          {!open && (
            <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-emerald-300 animate-ping" />
          )}
        </span>
        <span className="tracking-tight">{open ? "Close" : "Ask StudySpot"}</span>
      </button>
    </div>
  );
}
