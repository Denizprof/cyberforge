// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { Question } from "./content/schema";

/** What the browser receives: never contains answers, explanations or checks. */
export type PublicQuestion =
  | { id: string; type: "mcq"; prompt: string; options: string[]; hintCount: number; points: number }
  | { id: string; type: "multi"; prompt: string; options: string[]; hintCount: number; points: number; selectCount: number }
  | { id: string; type: "truefalse"; prompt: string; hintCount: number; points: number }
  | { id: string; type: "order"; prompt: string; items: { key: number; text: string }[]; hintCount: number; points: number }
  | { id: string; type: "command"; prompt: string; hintCount: number; points: number }
  | {
      id: string;
      type: "short" | "fill" | "predict" | "file" | "log" | "scenario" | "flag";
      prompt: string;
      placeholder?: string;
      hintCount: number;
      points: number;
    };

/** Deterministic shuffle so the order question looks the same on every render. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  // never present the solution already in order
  if (out.every((v, i) => v === items[i]) && out.length > 1) out.push(out.shift()!);
  return out;
}

/** The original index of the item shown at each position of an order question. */
function orderLayout(q: Extract<Question, { type: "order" }>): number[] {
  return seededShuffle(q.items.map((_, i) => i), q.id);
}

/** The submission that solves an order question: on-screen positions in the correct order. */
export function orderSolution(q: Extract<Question, { type: "order" }>): number[] {
  const layout = orderLayout(q);
  return q.items.map((_, i) => layout.indexOf(i));
}

export function toPublicQuestion(q: Question): PublicQuestion {
  const common = { id: q.id, prompt: q.prompt, hintCount: q.hints.length, points: q.points };
  switch (q.type) {
    case "mcq":
      return { ...common, type: "mcq", options: q.options };
    case "multi":
      return { ...common, type: "multi", options: q.options, selectCount: q.answer.length };
    case "truefalse":
      return { ...common, type: "truefalse" };
    case "order":
      return {
        ...common,
        type: "order",
        // `key` is the position on screen: the original index would give the solution away.
        items: orderLayout(q).map((original, key) => ({ key, text: q.items[original] })),
      };
    case "command":
      return { ...common, type: "command" };
    default:
      return { ...common, type: q.type, placeholder: q.placeholder };
  }
}

/** Normalizes free text: case, whitespace, wrapping quotes, trailing punctuation. */
export function normalizeAnswer(s: string): string {
  return s
    .normalize("NFKC")
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/[.!]+$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export type Submission = number | number[] | boolean | string;

export interface GradeResult {
  correct: boolean;
  /** Human feedback on a wrong answer. Never contains the solution. */
  feedback?: string;
  /** Present on correct answers only. */
  explanation?: string;
  /** For multi-select: whether the user picked the right count. */
  partial?: string;
}

const MAX_TEXT = 2000;

function defaultMatch(q: Extract<Question, { answer: string | string[] }>): "normalized" | "exact" | "regex" {
  if ("match" in q && q.match) return q.match;
  return q.type === "flag" ? "exact" : "normalized";
}

export function gradeText(q: Extract<Question, { answer: string | string[] }>, input: string): boolean {
  if (input.length > MAX_TEXT) return false;
  const accepted = Array.isArray(q.answer) ? q.answer : [q.answer];
  const mode = defaultMatch(q);
  if (mode === "exact") return accepted.some((a) => a.trim() === input.trim());
  if (mode === "regex") {
    const v = input.trim();
    return accepted.some((a) => new RegExp(`^(?:${a})$`, "i").test(v));
  }
  const n = normalizeAnswer(input);
  return accepted.some((a) => normalizeAnswer(a) === n);
}

/**
 * Grades a submission against a question. Throws on structurally invalid input
 * (wrong type), which the API layer maps to a 400 response.
 * `command` questions are graded separately against lab history (see lab/check.ts).
 */
export function grade(q: Question, submission: unknown): GradeResult {
  const wrong = (extra?: Partial<GradeResult>): GradeResult => ({
    correct: false,
    feedback: q.feedback ?? "Not quite. Re-read the lesson section related to this task, or open a hint.",
    ...extra,
  });
  const right: GradeResult = { correct: true, explanation: q.explanation };

  switch (q.type) {
    case "mcq": {
      if (typeof submission !== "number" || !Number.isInteger(submission)) throw new InvalidSubmission("expected an option index");
      return submission === q.answer ? right : wrong();
    }
    case "multi": {
      if (!Array.isArray(submission) || !submission.every((n) => Number.isInteger(n))) throw new InvalidSubmission("expected option indices");
      const picked = new Set(submission as number[]);
      const want = new Set(q.answer);
      const ok = picked.size === want.size && [...want].every((a) => picked.has(a));
      if (ok) return right;
      return wrong({ partial: picked.size !== want.size ? `This question has ${want.size} correct option(s); you selected ${picked.size}.` : undefined });
    }
    case "truefalse": {
      if (typeof submission !== "boolean") throw new InvalidSubmission("expected true or false");
      return submission === q.answer ? right : wrong();
    }
    case "order": {
      if (!Array.isArray(submission) || submission.length !== q.items.length || !submission.every((n) => Number.isInteger(n)))
        throw new InvalidSubmission("expected every item exactly once");
      if (new Set(submission).size !== q.items.length) throw new InvalidSubmission("expected every item exactly once");
      const solution = orderSolution(q);
      const firstWrong = (submission as number[]).findIndex((key, i) => key !== solution[i]);
      if (firstWrong === -1) return right;
      return wrong({ partial: firstWrong === 0 ? "The first step is out of place." : `The first ${firstWrong} step(s) are in the right place.` });
    }
    case "command":
      throw new InvalidSubmission("command tasks are checked against the lab terminal");
    default: {
      if (typeof submission !== "string") throw new InvalidSubmission("expected text");
      if (!submission.trim()) throw new InvalidSubmission("answer is empty");
      if (gradeText(q, submission)) return right;
      if (q.type === "flag" && !/^CF\{.*\}$/.test(submission.trim())) return wrong({ feedback: "Flags use the format CF{...}. Submit the whole flag including CF{ and }." });
      return wrong();
    }
  }
}

export class InvalidSubmission extends Error {}

/**
 * XP rules (documented in README):
 * - each question awards its points once, the first time it is answered correctly;
 * - every hint opened for that question reduces its award by 25% (floored at 25%);
 * - revealing the solution makes the question award 0 XP (it can still be completed);
 * - completing every question of a quest awards the quest's XP bonus once;
 * - wrong attempts never cost XP; retries are unlimited.
 */
export function questionAward(points: number, hintsUsed: number, revealed: boolean): number {
  if (revealed) return 0;
  const factor = Math.max(0.25, 1 - 0.25 * hintsUsed);
  return Math.round(points * factor);
}

export function levelForXp(xp: number) {
  // Level n requires 150 * n * (n - 1) / 2 cumulative XP: 0, 150, 450, 900, 1500 ...
  let level = 1;
  while (150 * ((level + 1) * level) / 2 <= xp) level++;
  const floor = (150 * level * (level - 1)) / 2;
  const next = (150 * (level + 1) * level) / 2;
  return { level, floor, next, progress: (xp - floor) / (next - floor) };
}
