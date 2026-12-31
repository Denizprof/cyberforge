// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Eye, Lightbulb, XCircle } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { PublicQuestion } from "@/lib/grading";
import { api, useToast } from "../Toaster";
import type { QuestionState } from "./types";

const TYPE_HINT: Record<string, string> = {
  mcq: "Choose one",
  multi: "Select all that apply",
  truefalse: "True or false",
  short: "Short answer",
  fill: "Fill in the blank",
  predict: "Predict the output",
  file: "File analysis",
  log: "Log investigation",
  scenario: "Scenario",
  flag: "Submit the flag",
  order: "Put the steps in order",
  command: "Terminal task",
};

function Md({ children }: { children: string }) {
  return (
    <div className="prose" style={{ fontSize: 15.5 }}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}

function parseLast(q: PublicQuestion, last: string | null): unknown {
  if (last === null) return undefined;
  if (["mcq", "multi", "truefalse", "order"].includes(q.type)) {
    try {
      return JSON.parse(last);
    } catch {
      return undefined;
    }
  }
  return last;
}

export interface AnswerOutcome {
  correct: boolean;
  feedback?: string;
  partial?: string;
  explanation?: string;
  xpAwarded: number;
  questCompleted: boolean;
  newAchievements: { id: string; title: string }[];
}

export function QuestionCard({ questId, q, index, state, onUpdate, onOutcome }: {
  questId: string;
  q: PublicQuestion;
  index: number;
  state: QuestionState;
  onUpdate: (s: Partial<QuestionState>) => void;
  onOutcome: (o: AnswerOutcome) => void;
}) {
  const toast = useToast();
  const initial = state.correct ? undefined : parseLast(q, state.lastAnswer);
  const [choice, setChoice] = useState<number | null>(q.type === "mcq" && typeof initial === "number" ? initial : null);
  const [multi, setMulti] = useState<number[]>(q.type === "multi" && Array.isArray(initial) ? (initial as number[]) : []);
  const [tf, setTf] = useState<boolean | null>(q.type === "truefalse" && typeof initial === "boolean" ? initial : null);
  const [text, setText] = useState<string>(typeof initial === "string" ? initial : "");
  const [order, setOrder] = useState<{ key: number; text: string }[]>(() => {
    if (q.type !== "order") return [];
    const last = parseLast(q, state.lastAnswer);
    const restored = Array.isArray(last) ? last.map((key) => q.items.find((x) => x.key === key)).filter((x) => x !== undefined) : [];
    return restored.length === q.items.length ? restored : q.items;
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string; partial?: string } | null>(null);
  const [confirmReveal, setConfirmReveal] = useState(false);

  const done = state.correct;

  function value(): unknown {
    switch (q.type) {
      case "mcq":
        return choice;
      case "multi":
        return multi;
      case "truefalse":
        return tf;
      case "order":
        return order.map((o) => o.key);
      case "command":
        return null;
      default:
        return text;
    }
  }

  const canSubmit = (() => {
    switch (q.type) {
      case "mcq":
        return choice !== null;
      case "multi":
        return multi.length > 0;
      case "truefalse":
        return tf !== null;
      case "order":
      case "command":
        return true;
      default:
        return text.trim().length > 0;
    }
  })();

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    try {
      const r = await api<AnswerOutcome & { attempts: number }>("/api/quest", { action: "answer", questId, questionId: q.id, answer: value() });
      if (r.correct) {
        setResult({ ok: true, msg: r.xpAwarded > 0 ? `Correct! +${r.xpAwarded} XP` : "Correct!" });
        onUpdate({ correct: true, explanation: r.explanation ?? null, attempts: r.attempts });
      } else {
        setResult({ ok: false, msg: r.feedback ?? "Not quite.", partial: r.partial });
        onUpdate({ attempts: r.attempts });
      }
      onOutcome(r);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function hint() {
    try {
      const r = await api<{ hints: string[] }>("/api/quest", { action: "hint", questId, questionId: q.id, index: state.hints.length });
      onUpdate({ hints: r.hints });
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  async function reveal() {
    try {
      const r = await api<{ solution: string; explanation: string; hints: string[] }>("/api/quest", { action: "reveal", questId, questionId: q.id });
      onUpdate({ revealed: true, solution: r.solution, explanation: r.explanation, hints: r.hints });
      setConfirmReveal(false);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };

  const name = `q-${q.id}`;
  return (
    <form className="question" data-state={done ? "correct" : "open"} onSubmit={submit} data-testid={`question-${q.id}`} aria-labelledby={`${name}-label`}>
      <div className="question-head">
        <span className="q-num">{index + 1}.</span>
        <div className="grow stack gap-1">
          <div className="row gap-2 wrap">
            <span className="small muted">{TYPE_HINT[q.type]}{q.type === "multi" ? ` (${q.selectCount})` : ""}</span>
            <span className="tiny faint">{q.points} XP</span>
            {done && <span className="badge badge-solved"><CheckCircle2 size={12} aria-hidden /> Solved</span>}
            {state.revealed && <span className="badge badge-warn">Solution revealed</span>}
          </div>
          <div id={`${name}-label`}><Md>{q.prompt}</Md></div>
        </div>
      </div>
      <div className="question-body">
        {q.type === "mcq" && (
          <div className="stack gap-2" role="radiogroup" aria-labelledby={`${name}-label`}>
            {q.options.map((o, i) => (
              <label key={i} className="option" data-checked={choice === i}>
                <input type="radio" name={name} checked={choice === i} disabled={done} onChange={() => setChoice(i)} />
                <span>{o}</span>
              </label>
            ))}
          </div>
        )}
        {q.type === "multi" && (
          <div className="stack gap-2" role="group" aria-labelledby={`${name}-label`}>
            {q.options.map((o, i) => (
              <label key={i} className="option" data-checked={multi.includes(i)}>
                <input type="checkbox" checked={multi.includes(i)} disabled={done} onChange={(e) => setMulti(e.target.checked ? [...multi, i] : multi.filter((x) => x !== i))} />
                <span>{o}</span>
              </label>
            ))}
          </div>
        )}
        {q.type === "truefalse" && (
          <div className="row gap-2" role="radiogroup" aria-labelledby={`${name}-label`}>
            {[true, false].map((v) => (
              <label key={String(v)} className="option grow" data-checked={tf === v}>
                <input type="radio" name={name} checked={tf === v} disabled={done} onChange={() => setTf(v)} />
                <span>{v ? "True" : "False"}</span>
              </label>
            ))}
          </div>
        )}
        {q.type === "order" && (
          <ol className="stack gap-1" style={{ listStyle: "none", padding: 0, margin: 0 }} aria-label="Steps, reorder with the arrow buttons">
            {order.map((o, i) => (
              <li key={o.key} className="order-item">
                <span className="idx">{i + 1}.</span>
                <span className="grow">{o.text}</span>
                <button type="button" className="btn btn-ghost btn-sm btn-icon" disabled={done || i === 0} onClick={() => move(i, -1)} aria-label={`Move "${o.text}" up`}><ArrowUp size={14} /></button>
                <button type="button" className="btn btn-ghost btn-sm btn-icon" disabled={done || i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Move "${o.text}" down`}><ArrowDown size={14} /></button>
              </li>
            ))}
          </ol>
        )}
        {q.type === "command" && !done && (
          <p className="small muted">Complete this task in the lab terminal, then press <strong>Check task</strong>. The check looks at the commands you ran and the state of the simulated machine.</p>
        )}
        {!["mcq", "multi", "truefalse", "order", "command"].includes(q.type) && (
          <div className="field">
            <label htmlFor={`${name}-input`} className="sr-only">Your answer</label>
            <input
              id={`${name}-input`}
              className={`input${q.type === "flag" || q.type === "predict" ? " input-mono" : ""}`}
              value={done ? "" : text}
              disabled={done}
              maxLength={500}
              autoComplete="off"
              spellCheck={false}
              placeholder={done ? "Solved" : ("placeholder" in q && q.placeholder) || (q.type === "flag" ? "CF{...}" : "Type your answer")}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}

        {result && !done && (
          <div className={`alert ${result.ok ? "alert-success" : "alert-error"}`} role="alert">
            {result.ok ? <CheckCircle2 size={16} aria-hidden /> : <XCircle size={16} aria-hidden />}
            <div>
              <div>{result.msg}</div>
              {result.partial && <div className="small muted">{result.partial}</div>}
            </div>
          </div>
        )}
        {result?.ok && done && <div className="alert alert-success" role="status"><CheckCircle2 size={16} aria-hidden /> {result.msg}</div>}

        {state.hints.map((h, i) => (
          <div key={i} className="hint"><strong>Hint {i + 1}</strong> <Md>{h}</Md></div>
        ))}
        {state.solution && (
          <div className="hint solution">
            <strong>Solution:</strong>
            <pre className="mono small" style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{state.solution}</pre>
          </div>
        )}
        {state.explanation && (done || state.revealed) && (
          <div className="explain"><strong>Why:</strong> <Md>{state.explanation}</Md></div>
        )}

        {!done && (
          <div className="row gap-2 wrap">
            <button className="btn btn-primary btn-sm" disabled={!canSubmit || busy} data-testid={`submit-${q.id}`}>
              {q.type === "command" ? "Check task" : q.type === "flag" ? "Submit flag" : "Submit answer"}
            </button>
            {state.hints.length < q.hintCount && (
              <button type="button" className="btn btn-sm" onClick={hint} data-testid={`hint-${q.id}`}>
                <Lightbulb size={14} aria-hidden /> Hint {state.hints.length + 1}/{q.hintCount}
              </button>
            )}
            {!state.revealed && (confirmReveal ? (
              <span className="row gap-1 small">
                Reveal costs this task&apos;s XP.
                <button type="button" className="btn btn-danger btn-sm" onClick={reveal}>Reveal</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmReveal(false)}>Cancel</button>
              </span>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmReveal(true)}>
                <Eye size={14} aria-hidden /> Show solution
              </button>
            ))}
            {state.attempts > 0 && <span className="tiny faint">{state.attempts} attempt{state.attempts === 1 ? "" : "s"}</span>}
          </div>
        )}
      </div>
    </form>
  );
}
