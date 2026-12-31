// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, ArrowRight, Award, CheckCircle2, Code2, FolderTree, MessageSquare, Network, PanelLeftClose, PanelLeftOpen, ScrollText, Terminal as TerminalIcon } from "lucide-react";
import { api, useToast } from "../Toaster";
import { QuestionCard, type AnswerOutcome } from "./QuestionCard";
import { ChatLab } from "./ChatLab";
import { Terminal, useLab } from "./Terminal";
import { CodeEditor, EvidenceViewer, FileExplorer, Topology } from "./Tools";
import type { ProgressView, PublicQuest, QuestionState } from "./types";

function Md({ children }: { children: string }) {
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> }}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

type Tool = "chat" | "terminal" | "files" | "evidence" | "network" | "code";

export function Workspace({ quest, initial, dockerEnabled }: { quest: PublicQuest; initial: ProgressView; dockerEnabled: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState(initial);
  const [collapsed, setCollapsed] = useState(false);
  const [leftPct, setLeftPct] = useState(44);
  const [completedNow, setCompletedNow] = useState<{ xp: number; achievements: string[] } | null>(null);
  const [sessionXp, setSessionXp] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const tools: { id: Tool; label: string; icon: typeof TerminalIcon }[] = [
    ...(quest.chatbot ? [{ id: "chat" as Tool, label: "Chat", icon: MessageSquare }] : []),
    ...(quest.hasLab ? [{ id: "terminal" as Tool, label: "Terminal", icon: TerminalIcon }, { id: "files" as Tool, label: "Files", icon: FolderTree }] : []),
    ...(quest.artifacts.length ? [{ id: "evidence" as Tool, label: "Evidence", icon: ScrollText }] : []),
    ...(quest.topology ? [{ id: "network" as Tool, label: "Network", icon: Network }] : []),
    ...(quest.starterCode ? [{ id: "code" as Tool, label: "Code", icon: Code2 }] : []),
  ];
  const [tool, setTool] = useState<Tool | null>(tools[0]?.id ?? null);
  const lab = useLab(quest.hasLab ? quest.id : "");

  // Mark the quest as started (and record "last opened" for resume) once the workspace mounts.
  useEffect(() => {
    api<ProgressView>("/api/quest", { action: "open", questId: quest.id }).catch(() => {});
  }, [quest.id]);

  // Count active learning time: 30 s ticks while the tab is visible and the user interacted recently.
  useEffect(() => {
    let last = Date.now();
    const mark = () => (last = Date.now());
    window.addEventListener("keydown", mark);
    window.addEventListener("pointerdown", mark);
    window.addEventListener("scroll", mark, true);
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - last < 120_000) api("/api/quest", { action: "time", questId: quest.id, seconds: 30 }).catch(() => {});
    }, 30_000);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", mark);
      window.removeEventListener("pointerdown", mark);
      window.removeEventListener("scroll", mark, true);
    };
  }, [quest.id]);

  const solved = quest.questions.filter((q) => view.questions[q.id]?.correct).length;
  const total = quest.questions.length;
  const complete = view.status === "completed";

  const update = useCallback((qid: string, patch: Partial<QuestionState>) => {
    setView((v) => ({ ...v, questions: { ...v.questions, [qid]: { ...v.questions[qid], ...patch } } }));
  }, []);

  const onOutcome = (o: AnswerOutcome) => {
    if (o.xpAwarded) setSessionXp((x) => x + o.xpAwarded);
    for (const a of o.newAchievements) toast(`Achievement unlocked: ${a.title}`, "success");
    if (o.questCompleted) {
      setView((v) => ({ ...v, status: "completed" }));
      setCompletedNow({ xp: sessionXp + o.xpAwarded, achievements: o.newAchievements.map((a) => a.title) });
      toast("Quest complete!", "success");
    }
    if (o.correct) router.refresh();
  };

  useEffect(() => {
    if (!completedNow) return;
    const still = document.documentElement.dataset.motion === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("completion")?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  }, [completedNow]);

  // drag-to-resize the lesson panel
  const startDrag = (e: React.PointerEvent) => {
    const grid = gridRef.current;
    if (!grid) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const rect = grid.getBoundingClientRect();
    const move = (ev: PointerEvent) => setLeftPct(Math.min(70, Math.max(25, ((ev.clientX - rect.left) / rect.width) * 100)));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="ws" ref={gridRef} data-collapsed={collapsed ? "left" : undefined} style={{ ["--ws-left" as string]: `${leftPct}%` }}>
      <section className="ws-left" aria-label="Lesson">
        <div className="ws-bar">
          <Link href={`/quests/${quest.id}`} className="btn btn-ghost btn-sm" aria-label="Back to quest overview"><ArrowLeft size={14} /></Link>
          <span className="small muted grow" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{quest.pathTitle}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setCollapsed(true)} aria-label="Collapse lesson panel"><PanelLeftClose size={15} /></button>
        </div>
        <div className="ws-section stack gap-4">
          <div>
            <div className="row gap-2 wrap" style={{ marginBottom: 6 }}>
              <span className="small muted">{quest.type}, {quest.difficulty}, {quest.minutes} min, {quest.xp} XP bonus</span>
            </div>
            <h1 data-testid="quest-title">{quest.title}</h1>
            <p className="muted" style={{ marginTop: 6 }}>{quest.summary}</p>
          </div>
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>You will learn to</div>
            <ul className="prose" style={{ margin: 0, fontSize: 15 }}>{quest.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
          </div>
          <article data-testid="lesson">
            <Md>{quest.lesson}</Md>
          </article>
          <section className="card card-pad" aria-labelledby="example-h">
            <h2 id="example-h" className="eyebrow" style={{ marginBottom: 8 }}>Practical example</h2>
            <Md>{quest.example}</Md>
          </section>
          {quest.references.length > 0 && (
            <section>
              <div className="eyebrow" style={{ marginBottom: 6 }}>Further reading (online, optional)</div>
              <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
                {quest.references.map((r) => <li key={r.url}><a className="link" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>)}
              </ul>
            </section>
          )}
        </div>
      </section>
      <div className="ws-gutter" role="separator" aria-orientation="vertical" aria-label="Resize lesson panel" tabIndex={0} onPointerDown={startDrag}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setLeftPct((p) => Math.max(25, p - 3));
          if (e.key === "ArrowRight") setLeftPct((p) => Math.min(70, p + 3));
        }}
      />
      <section className="ws-right" aria-label="Exercises">
        <div className="ws-bar">
          {collapsed && <button className="btn btn-ghost btn-sm" onClick={() => setCollapsed(false)} aria-label="Show lesson panel"><PanelLeftOpen size={15} /></button>}
          <div className="grow stack gap-1">
            <div className="row between small"><span><strong data-testid="solved-count">{solved}</strong>/{total} tasks</span>{sessionXp > 0 && <span className="badge">+{sessionXp} XP this session</span>}</div>
            <div className="progress" role="progressbar" aria-valuenow={solved} aria-valuemin={0} aria-valuemax={total} aria-label="Quest progress"><span style={{ width: `${(solved / total) * 100}%` }} /></div>
          </div>
          {complete && <span className="badge badge-solved"><CheckCircle2 size={12} aria-hidden /> Complete</span>}
        </div>

        {tools.length > 0 && (
          <div className="ws-section" style={{ paddingBottom: 0 }}>
            <div className="tabs" role="tablist" aria-label="Lab tools">
              {tools.map((t) => (
                <button key={t.id} role="tab" className="tab" aria-selected={tool === t.id} onClick={() => setTool(tool === t.id ? null : t.id)}>
                  <t.icon size={14} aria-hidden /> {t.label}
                </button>
              ))}
            </div>
            {/* Every tool stays mounted, so switching tabs keeps the terminal, chat and code as they were. */}
            {tools.map((t) => (
              <div key={t.id} style={{ paddingTop: 12 }} role="tabpanel" aria-label={t.label} hidden={tool !== t.id}>
                {t.id === "terminal" && (lab.info ? <Terminal questId={quest.id} info={lab.info} onChange={lab.refresh} /> : lab.error ? <div className="alert alert-error">{lab.error}</div> : <div className="small muted">Starting simulated lab…</div>)}
                {t.id === "chat" && quest.chatbot && <ChatLab questId={quest.id} bot={quest.chatbot} />}
                {t.id === "files" && lab.info && <FileExplorer key={lab.info.files.join("|")} questId={quest.id} files={lab.info.files} />}
                {t.id === "evidence" && <EvidenceViewer artifacts={quest.artifacts} />}
                {t.id === "network" && quest.topology && <Topology topo={quest.topology} />}
                {t.id === "code" && quest.starterCode && <CodeEditor starter={quest.starterCode} dockerEnabled={dockerEnabled} />}
              </div>
            ))}
          </div>
        )}

        <div className="ws-section stack gap-3">
          {(complete || completedNow) && (
            <div id="completion" className="card card-pad stack gap-2" data-testid="quest-complete">
              <div className="row gap-2"><h2>Quest complete</h2></div>
              <p className="small muted">
                {completedNow ? `You earned ${completedNow.xp} XP in this session, including the ${quest.xp} XP completion bonus.` : "You have completed this quest. Your answers and explanations are kept for review."}
              </p>
              {completedNow?.achievements.length ? <p className="small row gap-1"><Award size={14} aria-hidden /> Unlocked: {completedNow.achievements.join(", ")}</p> : null}
              <div className="row gap-2 wrap">
                {quest.nextQuest && <Link className="btn btn-primary btn-sm" href={`/quests/${quest.nextQuest.id}/play`}>Next: {quest.nextQuest.title} <ArrowRight size={13} aria-hidden /></Link>}
                <Link className="btn btn-sm" href={`/paths/${quest.pathId}`}>Back to path</Link>
                <Link className="btn btn-sm btn-ghost" href="/">Dashboard</Link>
              </div>
            </div>
          )}
          <h2 className="eyebrow">Tasks</h2>
          {quest.questions.map((q, i) => (
            <QuestionCard key={q.id} questId={quest.id} q={q} index={i} state={view.questions[q.id]} onUpdate={(p) => update(q.id, p)} onOutcome={onOutcome} />
          ))}
        </div>
      </section>
    </div>
  );
}
