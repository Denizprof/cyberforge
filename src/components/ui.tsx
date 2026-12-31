// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Lock } from "lucide-react";
import type { QuestWithPath } from "@/lib/content/loader";
import type { QuestStatus } from "@/lib/progress";

/**
 * Markdown is rendered with react-markdown, which never injects raw HTML
 * (no rehype-raw), so lesson content cannot introduce script tags (XSS-safe).
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

type QuestSummary = Pick<QuestWithPath, "id" | "title" | "summary" | "type" | "difficulty" | "minutes">;

const DIFFICULTIES = ["beginner", "intermediate", "advanced"];

export function DifficultyBadge({ d }: { d: string }) {
  const level = DIFFICULTIES.indexOf(d);
  return (
    <span className="badge">
      <span className="level-bars" aria-hidden>{DIFFICULTIES.map((x, i) => <i key={x} className={i <= level ? "on" : undefined} />)}</span>
      {d[0].toUpperCase() + d.slice(1)}
    </span>
  );
}

const TYPE_LABEL: Record<string, string> = { lesson: "Lesson", lab: "Lab", investigation: "Investigation", ctf: "CTF", coding: "Coding" };

export function TypeBadge({ t }: { t: string }) {
  return <span className="badge">{TYPE_LABEL[t] ?? TYPE_LABEL.lesson}</span>;
}

const STATUS_LABEL: Record<QuestStatus, string> = { completed: "done", started: "in progress", available: "ready to start", locked: "locked" };

function PortIcon() {
  return (
    <svg viewBox="0 0 24 22" aria-hidden>
      <path className="body" d="M1.5 1.5h21v19h-5v-3h-3v-2h-5v2h-3v3h-5z" />
      <rect className="led" x="4.5" y="5" width="5" height="3" />
    </svg>
  );
}

/** One port per quest. With `link` each port opens its quest; otherwise the row is a picture with a summary. */
export function Ports({ quests, statuses, link }: { quests: QuestSummary[]; statuses: Map<string, QuestStatus>; link?: boolean }) {
  const done = quests.filter((q) => statuses.get(q.id) === "completed").length;
  if (!link) {
    return (
      <span className="ports" role="img" aria-label={`${done} of ${quests.length} quests done`}>
        {quests.map((q) => <span key={q.id} className="port" data-s={statuses.get(q.id)}><PortIcon /></span>)}
      </span>
    );
  }
  return (
    <span className="ports">
      {quests.map((q) => {
        const label = `${q.title}, ${STATUS_LABEL[statuses.get(q.id)!]}`;
        return <Link key={q.id} href={`/quests/${q.id}`} className="port" data-s={statuses.get(q.id)} aria-label={label} title={label}><PortIcon /></Link>;
      })}
    </span>
  );
}

export function PortKey() {
  return (
    <ul className="port-key">
      {(["completed", "started", "available", "locked"] as const).map((s) => (
        <li key={s}><span className="port" data-s={s}><PortIcon /></span>{STATUS_LABEL[s]}</li>
      ))}
    </ul>
  );
}

export function StatusDot({ s }: { s: QuestStatus }) {
  return (
    <span className={`status-dot ${s}`} role="img" title={STATUS_LABEL[s]} aria-label={STATUS_LABEL[s]}>
      {s === "completed" ? <Check size={12} strokeWidth={3} /> : s === "locked" ? <Lock size={14} /> : null}
    </span>
  );
}

export function Progress({ pct, label }: { pct: number; label?: string }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "progress"}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function QuestRow({ q, status, note }: { q: QuestSummary; status: QuestStatus; note?: string }) {
  return (
    <Link href={`/quests/${q.id}`} className="quest-row" data-locked={status === "locked"}>
      <StatusDot s={status} />
      <div>
        <div className="title">{q.title}</div>
        <div className="summary">{q.summary}</div>
        {note && <div className="tiny faint">{note}</div>}
      </div>
      <TypeBadge t={q.type} />
      <DifficultyBadge d={q.difficulty} />
      <span className="end">{q.minutes} min</span>
    </Link>
  );
}

export function formatDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
