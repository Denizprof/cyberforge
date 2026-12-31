// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Send } from "lucide-react";
import type { ChatResult } from "@/lib/lab/chatbot";
import { api } from "../Toaster";
import type { PublicChatbot } from "./types";

type Turn = { from: "you" | "bot" | "error"; text: string; steps?: ChatResult["steps"] };

const MAX_MESSAGE = 1000;
const MAX_DOCUMENT = 4000;

export function ChatLab({ questId, bot }: { questId: string; bot: PublicChatbot }) {
  const greeting: Turn = { from: "bot", text: bot.greeting };
  const [turns, setTurns] = useState<Turn[]>([greeting]);
  const [message, setMessage] = useState("");
  const [doc, setDoc] = useState(bot.document?.content ?? "");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = message.trim();
    if (!text || busy) return;
    setBusy(true);
    setMessage("");
    setTurns((t) => [...t, { from: "you", text }]);
    try {
      const r = await api<ChatResult>("/api/lab", { action: "chat", questId, message: text, document: doc });
      setTurns((t) => [...t, { from: "bot", text: r.reply, steps: r.steps }]);
    } catch (err) {
      setTurns((t) => [...t, { from: "error", text: (err as Error).message }]);
      setMessage(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat">
      <div className="chat-bar">
        <strong>{bot.name}</strong>
        <span className="small muted grow">Simulated: scripted replies, no AI model</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTurns([greeting])}><RotateCcw size={13} aria-hidden /> New chat</button>
      </div>
      {bot.document && (
        <div className="chat-doc">
          <div className="row between gap-2"><label htmlFor={`doc-${questId}`}>{bot.document.name} <span className="muted">(you control this text)</span></label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDoc(bot.document!.content)}>Undo edits</button></div>
          <textarea id={`doc-${questId}`} className="textarea input-mono" rows={7} maxLength={MAX_DOCUMENT} spellCheck={false} value={doc} data-testid="chat-document" onChange={(e) => setDoc(e.target.value)} />
        </div>
      )}
      <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-label="Conversation" data-testid="chat-log" tabIndex={0}>
        {turns.map((t, i) => (
          <div key={i} className="turn" data-from={t.from}>
            <span className="sr-only">{t.from === "you" ? "You: " : t.from === "bot" ? `${bot.name}: ` : "Error: "}</span>
            <p>{t.text}</p>
            {t.steps && (
              <details onToggle={(e) => { if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: "nearest" }); }}>
                <summary>What happened inside</summary>
                <ol>{t.steps.map((s) => <li key={s.layer}><strong>{s.layer[0].toUpperCase() + s.layer.slice(1)}{s.blocked ? ", blocked" : ""}</strong> {s.note}</li>)}</ol>
              </details>
            )}
          </div>
        ))}
      </div>
      <form className="chat-send" onSubmit={send}>
        <label htmlFor={`chat-${questId}`} className="sr-only">Message to {bot.name}</label>
        <input id={`chat-${questId}`} className="input" autoComplete="off" placeholder={`Message ${bot.name}`} maxLength={MAX_MESSAGE} value={message} data-testid="chat-input" onChange={(e) => setMessage(e.target.value)} />
        <button className="btn btn-primary" disabled={busy || !message.trim()}><Send size={15} aria-hidden /> Send</button>
      </form>
    </div>
  );
}
