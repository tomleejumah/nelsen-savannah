import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useRouterState } from "@tanstack/react-router";
import { onAuthStateChanged, type User } from "firebase/auth";
import { Send, Sparkles, X } from "lucide-react";

import { getFirebaseAuth } from "@/lib/firebase";
import {
  fetchAssistantConfig,
  fetchAssistantHistory,
  postAssistantChat,
  type AssistantMessageDto,
} from "@/lib/lmsApi";

const POSITION_KEY = "nelsen-assistant-fab";

type FabPosition = { x: number; y: number };

function readPosition(): FabPosition | null {
  try {
    const raw = localStorage.getItem(POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FabPosition;
    if (typeof parsed.x === "number" && typeof parsed.y === "number") return parsed;
  } catch {
    return null;
  }
  return null;
}

function clampPosition(x: number, y: number): FabPosition {
  const size = 56;
  const maxX = Math.max(8, window.innerWidth - size - 8);
  const maxY = Math.max(8, window.innerHeight - size - 8);
  return {
    x: Math.min(maxX, Math.max(8, x)),
    y: Math.min(maxY, Math.max(8, y)),
  };
}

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
  const [position, setPosition] = useState<FabPosition | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (next) => setUser(next));
  }, []);

  useEffect(() => {
    const saved = readPosition();
    if (saved) setPosition(clampPosition(saved.x, saved.y));
    else setPosition(clampPosition(window.innerWidth - 80, window.innerHeight - 96));
    const onResize = () => {
      setPosition((current) =>
        current ? clampPosition(current.x, current.y) : clampPosition(window.innerWidth - 80, window.innerHeight - 96),
      );
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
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

  if (!user || !enabled || pathname === "/login" || !position) return null;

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

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    setPosition(clampPosition(drag.originX + dx, drag.originY + dy));
  }

  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (drag.moved) {
      const next = clampPosition(drag.originX + (event.clientX - drag.startX), drag.originY + (event.clientY - drag.startY));
      setPosition(next);
      localStorage.setItem(POSITION_KEY, JSON.stringify(next));
      return;
    }
    setOpen((value) => !value);
  }

  const panelLeft = Math.min(position.x, Math.max(8, window.innerWidth - 400));
  const panelAbove = position.y > 280;

  return (
    <>
      {open ? (
        <section
          className="fixed z-40 flex h-[min(32rem,70vh)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-xl"
          style={{
            left: panelLeft,
            top: panelAbove ? Math.max(8, position.y - 12 - Math.min(512, window.innerHeight * 0.7)) : position.y + 68,
          }}
        >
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
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="fixed z-40 inline-flex h-14 w-14 cursor-grab items-center justify-center rounded-full bg-maroon text-white shadow-lg active:cursor-grabbing"
        style={{ left: position.x, top: position.y }}
        aria-label={open ? "Close assistant" : "Open assistant"}
      >
        <Sparkles className="h-6 w-6" />
      </button>
    </>
  );
}
