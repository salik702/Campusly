"use client";

import {
  ArrowRight,
  Bot,
  Eraser,
  Info,
  MapPin,
  Navigation,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlaceDetail } from "@/components/place/PlaceDetail";
import { useCampus } from "@/components/providers/CampusProvider";
import { ErrorPanel, LoadingPanel, StatusBadge } from "@/components/ui/Primitives";
import { STARTER_QUESTIONS } from "@/lib/companion";
import { useAppStore } from "@/lib/store";
import { useHasMounted } from "@/lib/use-mounted";
import type { CampusData, ChatMessage, Destination } from "@/lib/types";

const WELCOME_ID = "campusly-welcome";

function welcomeMessage(): ChatMessage {
  return {
    id: WELCOME_ID,
    role: "assistant",
    content:
      "Assalam-o-Alaikum! I'm CAMPUSLY Companion, your guide to the University of South Asia Cantt Campus.\n\nAsk me where something is, what a place is like, or what to expect on your first day. I only share what is verified or clearly marked as estimated — and I'll never make up a route. When a place is mapped, tap “Show route” and the navigation screen will guide you.",
    destinationIds: [],
    suggestions: STARTER_QUESTIONS.slice(0, 3),
    source: "fallback",
    createdAt: 0,
  };
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function DestinationChips({
  data,
  ids,
  onOpen,
}: {
  data: CampusData;
  ids: string[];
  onOpen: (destination: Destination) => void;
}) {
  const items = ids
    .map((id) => data.destinations.find((d) => d.id === id))
    .filter((d): d is Destination => Boolean(d));
  if (items.length === 0) return null;
  return (
    <div className="mt-3 space-y-2">
      {items.map((destination) => (
        <div key={destination.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-300/15 bg-ink-950/50 px-3 py-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-sky-300/20 bg-sky-400/10 text-sky-200">
            <MapPin className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{destination.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <StatusBadge status={destination.status} />
              {!destination.nodeId ? (
                <span className="text-[10px] font-medium text-amber-200">No route — location not verified</span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => onOpen(destination)} className="btn-ghost px-2.5 py-1.5 text-[11px]">
              Details
            </button>
            {destination.nodeId ? (
              <Link href={`/navigate?to=${destination.id}`} className="btn-primary px-2.5 py-1.5 text-[11px]">
                <Navigation className="h-3 w-3" aria-hidden /> Show route
              </Link>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CompanionChat() {
  const searchParams = useSearchParams();
  const { data, loading, error, reload } = useCampus();
  const mounted = useHasMounted();
  const storedMessages = useAppStore((s) => s.companionMessages);
  const setStoredMessages = useAppStore((s) => s.setCompanionMessages);
  const clearCompanion = useAppStore((s) => s.clearCompanion);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [contextId, setContextId] = useState<string | null>(searchParams.get("place"));
  const [detailDestination, setDetailDestination] = useState<Destination | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const contextDestination = useMemo(
    () => (data && contextId ? data.destinations.find((d) => d.id === contextId) ?? null : null),
    [data, contextId],
  );

  const messages: ChatMessage[] = useMemo(() => {
    if (!mounted || !data) return [];
    const base = storedMessages.length > 0 ? storedMessages : [welcomeMessage()];
    return base;
  }, [mounted, storedMessages, data]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, sending]);

  const send = useCallback(
    async (raw: string) => {
      const content = raw.trim();
      if (!content || sending || !data) return;
      const base = messages.length > 0 ? messages : [welcomeMessage()];
      const userMessage: ChatMessage = { id: newId(), role: "user", content, createdAt: Date.now() };
      const next = [...base, userMessage];
      setStoredMessages(next);
      setInput("");
      setSending(true);
      setSendError(null);
      setFailedText(null);
      setFallbackNote(null);
      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: next.slice(-10).map((message) => ({ role: message.role, content: message.content })),
            contextDestinationId: contextDestination?.id ?? null,
          }),
        });
        const payload = (await response.json()) as {
          reply?: string;
          destinationIds?: string[];
          suggestedQuestions?: string[];
          source?: "groq" | "grok" | "fallback";
          fallbackReason?: string;
          error?: string;
        };
        if (!response.ok || !payload.reply) {
          throw new Error(payload.error ?? `The companion service replied with HTTP ${response.status}.`);
        }
        const assistantMessage: ChatMessage = {
          id: newId(),
          role: "assistant",
          content: payload.reply,
          destinationIds: payload.destinationIds ?? [],
          suggestions: payload.suggestedQuestions ?? [],
          source: payload.source ?? "fallback",
          createdAt: Date.now(),
        };
        setStoredMessages([...next, assistantMessage]);
        if (payload.source === "fallback" && payload.fallbackReason) setFallbackNote(payload.fallbackReason);
      } catch (err) {
        setSendError(
          err instanceof Error
            ? `${err.message} Check your connection and try again — or browse the campus directory while the companion is offline.`
            : "The companion could not be reached. Check your connection and try again.",
        );
        setFailedText(content);
      } finally {
        setSending(false);
        inputRef.current?.focus();
      }
    },
    [contextDestination, data, messages, sending, setStoredMessages],
  );

  if (loading && !data) {
    return (
      <div className="container-page py-10">
        <LoadingPanel label="Waking up your campus companion…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="container-page py-10">
        <ErrorPanel title="Companion unavailable" message={error ?? "Campus data could not be loaded."} onRetry={() => void reload()} />
      </div>
    );
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const suggestions = (lastAssistant?.suggestions?.length ? lastAssistant.suggestions : STARTER_QUESTIONS).slice(0, 4);

  return (
    <div className="container-page py-7 sm:py-9">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Chat column */}
        <section className="panel flex min-h-[68dvh] flex-col overflow-hidden lg:h-[calc(100dvh-120px)] lg:max-h-[860px] lg:min-h-[600px]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 to-cyan-300 text-ink-950">
                <Bot className="h-5 w-5" aria-hidden />
                <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-ink-900 bg-emerald-400" />
              </span>
              <div className="min-w-0">
                <h1 className="font-display truncate text-lg font-semibold text-white">Campus Companion</h1>
                <p className="truncate text-[11px] text-mist-400">AI guide · server-side Groq · offline guide fallback</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                clearCompanion();
                setFallbackNote(null);
                setSendError(null);
                setFailedText(null);
              }}
              className="btn-ghost px-2.5 py-1.5 text-xs"
              disabled={sending || storedMessages.length === 0}
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden /> Clear chat
            </button>
          </div>

          {/* Context chip */}
          {contextDestination ? (
            <div className="flex items-center gap-2 border-b border-white/6 bg-sky-400/[0.06] px-4 py-2.5 text-xs text-mist-200 sm:px-5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                Asking in the context of <strong className="text-white">{contextDestination.name}</strong>
              </span>
              <button type="button" onClick={() => setContextId(null)} className="cursor-pointer font-semibold text-sky-200 underline underline-offset-2">
                Remove
              </button>
            </div>
          ) : null}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5" aria-live="polite" aria-label="Conversation">
            {messages.map((message) => {
              const isUser = message.role === "user";
              const isWelcome = message.id === WELCOME_ID;
              return (
                <div key={message.id} className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${
                      isUser ? "border-white/12 bg-white/6 text-mist-200" : "border-sky-300/25 bg-sky-400/12 text-sky-200"
                    }`}
                  >
                    {isUser ? <User className="h-4 w-4" aria-hidden /> : <Bot className="h-4 w-4" aria-hidden />}
                  </span>
                  <div className={`min-w-0 max-w-[86%] sm:max-w-[78%] ${isUser ? "items-end" : ""}`}>
                    <div
                      className={`animate-rise rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                        isUser
                          ? "rounded-tr-md bg-gradient-to-br from-sky-400 to-cyan-300 text-ink-950"
                          : "rounded-tl-md border border-white/8 bg-ink-950/55 text-mist-100"
                      }`}
                    >
                      {message.content}
                    </div>
                    {!isUser && message.destinationIds && message.destinationIds.length > 0 ? (
                      <DestinationChips data={data} ids={message.destinationIds} onOpen={setDetailDestination} />
                    ) : null}
                    {!isUser && !isWelcome && message.source ? (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[10px] text-mist-500">
                        {message.source === "fallback" ? (
                          <>
                            <ShieldCheck className="h-3 w-3" aria-hidden /> Built-in campus guide (no AI call)
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3 w-3" aria-hidden /> AI reply via {message.source === "groq" ? "Groq" : "Grok"} — checked against campus data
                          </>
                        )}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {sending ? (
              <div className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-sky-300/25 bg-sky-400/12 text-sky-200">
                  <Bot className="h-4 w-4" aria-hidden />
                </span>
                <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-white/8 bg-ink-950/55 px-4 py-3.5" role="status" aria-label="Companion is typing">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300 [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300 [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300" />
                </div>
              </div>
            ) : null}

            {fallbackNote ? (
              <p className="flex items-start gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5 text-[11px] leading-relaxed text-mist-400">
                <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>{fallbackNote}</span>
              </p>
            ) : null}

            {sendError ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-100" role="alert">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <div className="flex-1">
                  <p>{sendError}</p>
                  {failedText ? (
                    <button type="button" onClick={() => void send(failedText)} className="btn-secondary mt-2.5 px-3 py-1.5 text-[11px]">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Try again
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Suggestions */}
          <div className="border-t border-white/8 px-4 pt-3 sm:px-5">
            <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void send(suggestion)}
                  disabled={sending}
                  className="chip shrink-0 disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          {/* Composer */}
          <form
            className="flex items-end gap-2 px-4 pt-1 pb-4 sm:px-5"
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
          >
            <label htmlFor="companion-input" className="sr-only">
              Message the Campus Companion
            </label>
            <textarea
              id="companion-input"
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              maxLength={1000}
              placeholder="Ask about a place, or your first day…"
              className="input max-h-32 min-h-[46px] flex-1 resize-none py-3"
              disabled={sending}
            />
            <button type="submit" className="btn-primary h-[46px] px-4" disabled={sending || !input.trim()} aria-label="Send message">
              {sending ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>

        {/* Side info */}
        <aside className="space-y-4">
          <div className="panel p-5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
              <Sparkles className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="font-display mt-4 text-lg font-semibold text-white">Ask me things like…</h2>
            <ul className="mt-3 space-y-2">
              {STARTER_QUESTIONS.map((question) => (
                <li key={question}>
                  <button
                    type="button"
                    onClick={() => void send(question)}
                    disabled={sending}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5 text-left text-xs font-medium text-mist-200 transition hover:border-sky-300/30 hover:bg-sky-400/8 hover:text-white disabled:opacity-50"
                  >
                    {question}
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-mist-500" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-4 text-xs leading-relaxed text-mist-300">
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
              <span>
                <span className="font-semibold text-mist-100">Your key stays private. </span>
                The AI call runs only on the server using the Groq API key from <code className="rounded bg-white/6 px-1">.env</code>.
                If the AI is unavailable or rate-limited, the built-in campus guide answers instead.
              </span>
            </p>
            <p className="mt-3 flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden />
              <span>
                <span className="font-semibold text-mist-100">No AI-drawn routes. </span>
                The companion can recommend a place, but only the walkway-graph router draws the path. Use the{" "}
                <span className="font-semibold text-sky-200">Show route</span> button on a place card.
              </span>
            </p>
          </div>

          <Link href="/navigate" className="btn-secondary w-full">
            <Navigation className="h-4 w-4" aria-hidden /> Plan a walk instead
          </Link>
        </aside>
      </div>

      <PlaceDetail
        data={data}
        destination={detailDestination}
        open={Boolean(detailDestination)}
        onClose={() => setDetailDestination(null)}
      />
    </div>
  );
}
