import { useEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { onAuthStateChanged, type User } from "firebase/auth";
import { MessageCircle, Send, X } from "lucide-react";

import { getFirebaseAuth } from "@/lib/firebase";
import {
  fetchAssistantConfig,
  fetchAssistantHistory,
  postAssistantChat,
  type AssistantMessageDto,
} from "@/lib/lmsApi";

export function AssistantWidget() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [name, setName] = useState("Nelsen assistant");
  const [messages, setMessages] = useState<AssistantMessageDto[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (next) => setUser(next));
  }, []);

  useEffect(() => {
    if (!user) {
      setEnabled(false);
      setOpen(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const token = await user.getIdToken();
      const config = await fetchAssistantConfig(token);
      if (cancelled) return;
      setEnabled(Boolean(config.ok && config.data?.enabled));
      if (config.data?.name) setName(config.data.name);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!open || !user) return;
    let cancelled = false;
    void (async () => {
      const token = await user.getIdToken();
      const history = await fetchAssistantHistory(token);
      if (!cancelled && history.ok && history.data) setMessages(history.data.messages);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, open]);

  if (!user || !enabled || pathname === "/login") return null;

  async function send() {
    const text = draft.trim();
    if (!text || !user || busy) return;
    setBusy(true);
    setError(null);
    setDraft("");
    const optimistic: AssistantMessageDto = {
      messageId: `local-${Date.now()}`,
      role: "user",
      text,
      createdAt: Date.now(),
    };
    setMessages((current) => [...current, optimistic]);
    try {
      const token = await user.getIdToken();
      const trackMatch = pathname.match(/^\/learning\/([^/]+)/);
      const result = await postAssistantChat(token, {
        message: text,
        trackId: trackMatch?.[1],
        screen: pathname,
      });
      if (!result.ok || !result.data) {
        setError(result.error || "The assistant could not reply.");
        return;
      }
      setMessages((current) => [
        ...current,
        {
          messageId: result.data!.messageId,
          role: "assistant",
          text: result.data!.reply,
          createdAt: result.data!.createdAt,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The assistant could not reply.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end p-4 sm:p-6">
      <div className="pointer-events-auto flex flex-col items-end gap-3">
        {open ? (
          <section className="flex h-[min(32rem,70vh)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-xl">
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="font-display text-sm font-semibold">{name}</p>
                <p className="text-xs text-muted-foreground">Ask about your courses and school work</p>
              </div>
              <button
                type="button"
                className="rounded-full p-2 hover:bg-accent"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Ask a question about a course, a lesson, or how to use your school workspace.
                </p>
              ) : null}
              {messages.map((message) => (
                <p
                  key={message.messageId}
                  className={
                    message.role === "user"
                      ? "ml-8 rounded-2xl bg-maroon px-3 py-2 text-sm text-white"
                      : "mr-8 rounded-2xl bg-muted px-3 py-2 text-sm"
                  }
                >
                  {message.text}
                </p>
              ))}
              {busy ? <p className="text-xs text-muted-foreground">Thinking…</p> : null}
              {error ? <p className="text-xs text-destructive">{error}</p> : null}
              <div ref={endRef} />
            </div>
            <form
              className="flex gap-2 border-t border-border p-3"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ask the assistant"
                className="h-10 flex-1 rounded-full border border-input bg-background px-3 text-sm"
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-maroon text-white disabled:opacity-50"
                aria-label="Send"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </section>
        ) : null}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-maroon text-white shadow-lg"
          aria-label={open ? "Close assistant" : "Open assistant"}
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
