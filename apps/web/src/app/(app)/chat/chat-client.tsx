"use client";

import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { apiFetch, ApiRequestError } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { SectionLabel } from "@/components/ui/section-label";

type Message = {
  role: "user" | "assistant";
  content: string;
};

const SUGGESTED_QUESTIONS = [
  "Slowest day?",
  "What sold best this week?",
  "Compare this week vs last",
  "Should I prep more tomorrow?",
];

export function ChatClient({ businessName }: { businessName: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(text: string) {
    if (!text.trim() || isLoading) return;

    const userMessage: Message = { role: "user", content: text.trim() };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput("");
    setIsLoading(true);

    try {
      const data = await apiFetch<{ response: string }>(
        "/api/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text.trim(),
            history: updatedMessages.slice(-8),
          }),
        },
        { fallbackMessage: "Something went wrong" }
      );
      setMessages([
        ...updatedMessages,
        { role: "assistant", content: data.response },
      ]);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 503) {
          setMessages([
            ...updatedMessages,
            { role: "assistant", content: "I'm temporarily unavailable. Please try again in a moment." },
          ]);
        } else {
          toast.error(err.message);
        }
      } else {
        toast.error("Failed to send message");
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col min-h-0">
      <div className="px-5 pt-14 pb-2">
        <div className="flex items-start justify-between">
          <div>
            <SectionLabel>Your data, only</SectionLabel>
            <h1 className="mt-1 font-serif text-[32px] font-medium tracking-tight text-text-headings">Ask Freshcast</h1>
          </div>
          <Badge variant="success">Private</Badge>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8">
            <div className="rounded-2xl border border-border-primary bg-surface-container-layer-1 px-4 py-3 text-sm leading-relaxed text-soft-foreground">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-action">Freshcast</span>
              <p className="mt-1">Morning. Want me to pull anything useful about {businessName} for today?</p>
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            className={`mb-2.5 flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[78%] rounded-2xl px-3.5 py-3 text-sm leading-relaxed ${
                msg.role === "user"
                  ? "rounded-br-md bg-surface-inverse text-inverse-foreground"
                  : "rounded-bl-md border border-border-primary bg-surface-container-layer-1 text-text-headings"
              }`}
            >
              {msg.role === "assistant" && (
                <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-text-action">Freshcast</p>
              )}
              <p className="whitespace-pre-wrap">{msg.content}</p>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="mb-2.5 flex justify-start">
            <div className="rounded-2xl rounded-bl-md border border-border-primary bg-surface-container-layer-1 px-3.5 py-3">
              <p className="text-sm text-text-body">Thinking...</p>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {messages.length === 0 && (
        <div className="flex gap-1.5 overflow-x-auto px-4 pb-3">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => sendMessage(q)}
              disabled={isLoading}
              className="shrink-0 rounded-full border border-border-primary bg-surface-container-layer-1 px-3 py-2 text-[13px] text-soft-foreground whitespace-nowrap"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <div className="px-4 pb-4">
        <div className="flex items-center gap-2 rounded-full border border-border-primary bg-surface-container-layer-1 py-2.5 pl-4 pr-2.5">
          <input
            className="flex-1 bg-transparent text-sm text-text-headings placeholder:text-text-labels outline-none"
            placeholder="Ask a question…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage(input)}
            disabled={isLoading}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={isLoading || !input.trim()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-button-surface-primary disabled:opacity-40"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M5 12l7-7 7 7M12 5v16" className="stroke-text-on-action" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
