// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { getDb, tx } from "./db";
import { getLibrary, type Library, type QuestWithPath } from "./content/loader";
import type { Question } from "./content/schema";
import { grade, InvalidSubmission, levelForXp, questionAward, type GradeResult, orderSolution } from "./grading";
import { chatReply } from "./lab/chatbot";
import { checkCommandTask } from "./lab/check";
import { execute } from "./lab/shell";
import { createState, type LabState } from "./lab/vfs";
import { ACHIEVEMENTS, type AchievementContext } from "./achievements";

export class ProgressError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const now = () => Date.now();

// ---------------------------------------------------------------- settings

export interface Settings {
  onboarded: boolean;
  displayName: string;
  theme: "dark" | "light" | "system";
  experience: "new" | "some" | "experienced";
  dailyGoalMinutes: number;
  ignorePrerequisites: boolean;
  reducedMotion: boolean;
  terminalFontSize: number;
  dockerSandbox: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  displayName: "",
  theme: "dark",
  experience: "new",
  dailyGoalMinutes: 20,
  ignorePrerequisites: false,
  reducedMotion: false,
  terminalFontSize: 14,
  dockerSandbox: false,
};

export function getSettings(): Settings {
  const rows = getDb().prepare("SELECT key, value FROM settings WHERE key NOT LIKE 'daily:%'").all() as { key: string; value: string }[];
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (r.key in DEFAULT_SETTINGS) {
      try {
        s[r.key] = JSON.parse(r.value);
      } catch {
        /* ignore corrupt value, keep default */
      }
    }
  }
  return s as unknown as Settings;
}

export function saveSettings(patch: Partial<Settings>) {
  const stmt = getDb().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  tx(() => {
    for (const [k, v] of Object.entries(patch)) if (k in DEFAULT_SETTINGS && v !== undefined) stmt.run(k, JSON.stringify(v));
  });
  return getSettings();
}

// ---------------------------------------------------------------- quest state

export type QuestStatus = "locked" | "available" | "started" | "completed";

interface QuestRow {
  quest_id: string;
  status: "started" | "completed";
  started_at: number;
  completed_at: number | null;
  last_opened_at: number;
  time_spent_sec: number;
}
interface QuestionRow {
  quest_id: string;
  question_id: string;
  attempts: number;
  correct: number;
  hints_used: number;
  revealed: number;
  last_answer: string | null;
  solved_at: number | null;
}

export function allQuestRows(): Map<string, QuestRow> {
  const rows = getDb().prepare("SELECT * FROM quest_progress").all() as unknown as QuestRow[];
  return new Map(rows.map((r) => [r.quest_id, r]));
}

export function completedSet(rows = allQuestRows()): Set<string> {
  return new Set([...rows.values()].filter((r) => r.status === "completed").map((r) => r.quest_id));
}

export function questStatus(q: QuestWithPath, rows: Map<string, QuestRow>, ignorePrereqs: boolean): QuestStatus {
  const r = rows.get(q.id);
  if (r?.status === "completed") return "completed";
  if (r?.status === "started") return "started";
  if (!ignorePrereqs && q.prerequisites.some((p) => rows.get(p)?.status !== "completed")) return "locked";
  return "available";
}

export function statusMap(lib: Library = getLibrary()): Map<string, QuestStatus> {
  const rows = allQuestRows();
  const ignore = getSettings().ignorePrerequisites;
  return new Map(lib.quests.map((q) => [q.id, questStatus(q, rows, ignore)]));
}

function requireQuest(questId: string): QuestWithPath {
  const q = getLibrary().questById.get(questId);
  if (!q) throw new ProgressError("Quest not found", 404);
  return q;
}

function requireUnlocked(q: QuestWithPath) {
  const status = questStatus(q, allQuestRows(), getSettings().ignorePrerequisites);
  if (status === "locked") throw new ProgressError("This quest is locked. Complete its prerequisites first.", 403);
}

function requireQuestion(q: QuestWithPath, questionId: string): Question {
  const question = q.questions.find((x) => x.id === questionId);
  if (!question) throw new ProgressError("Question not found", 404);
  return question;
}

function logActivity(kind: string, questId: string | null, detail?: string) {
  getDb().prepare("INSERT INTO activity (kind, quest_id, detail, created_at) VALUES (?, ?, ?, ?)").run(kind, questId, detail ?? null, now());
}

export function openQuest(questId: string) {
  const q = requireQuest(questId);
  requireUnlocked(q);
  const d = getDb();
  const existing = d.prepare("SELECT quest_id FROM quest_progress WHERE quest_id = ?").get(questId);
  if (existing) d.prepare("UPDATE quest_progress SET last_opened_at = ? WHERE quest_id = ?").run(now(), questId);
  else {
    d.prepare("INSERT INTO quest_progress (quest_id, status, started_at, last_opened_at) VALUES (?, 'started', ?, ?)").run(questId, now(), now());
    logActivity("start", questId);
  }
}

export function questionRows(questId: string): Map<string, QuestionRow> {
  const rows = getDb().prepare("SELECT * FROM question_progress WHERE quest_id = ?").all(questId) as unknown as QuestionRow[];
  return new Map(rows.map((r) => [r.question_id, r]));
}

function upsertQuestion(questId: string, questionId: string) {
  getDb().prepare("INSERT OR IGNORE INTO question_progress (quest_id, question_id) VALUES (?, ?)").run(questId, questionId);
}

/** Inserts an XP event; the UNIQUE constraint makes repeated awards impossible. Returns the amount actually awarded. */
function award(questId: string, ref: string, reason: string, amount: number): number {
  if (amount <= 0) return 0;
  const r = getDb().prepare("INSERT OR IGNORE INTO xp_events (quest_id, ref, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)").run(questId, ref, amount, reason, now());
  return Number(r.changes) > 0 ? amount : 0;
}

export function totalXp(): number {
  return Number((getDb().prepare("SELECT COALESCE(SUM(amount), 0) AS xp FROM xp_events").get() as { xp: number }).xp);
}

// ---------------------------------------------------------------- answering

export interface SubmitOutcome extends GradeResult {
  xpAwarded: number;
  questCompleted: boolean;
  newAchievements: { id: string; title: string }[];
  attempts: number;
}

/** Grades an answer on the server, records the attempt and awards XP exactly once. */
export function submitAnswer(questId: string, questionId: string, submission: unknown): SubmitOutcome {
  const q = requireQuest(questId);
  requireUnlocked(q);
  const question = requireQuestion(q, questionId);
  let result: GradeResult;
  if (question.type === "command") {
    const env = getLibrary().labs.get(q.lab!);
    const r = checkCommandTask(question, loadLabState(questId), env?.home ?? "/home/student");
    result = r.correct ? { correct: true, explanation: question.explanation } : { correct: false, feedback: r.reason };
  } else {
    try {
      result = grade(question, submission);
    } catch (e) {
      if (e instanceof InvalidSubmission) throw new ProgressError(e.message, 400);
      throw e;
    }
  }

  return tx((d) => {
    if (!d.prepare("SELECT 1 FROM quest_progress WHERE quest_id = ?").get(questId))
      d.prepare("INSERT INTO quest_progress (quest_id, status, started_at, last_opened_at) VALUES (?, 'started', ?, ?)").run(questId, now(), now());
    upsertQuestion(questId, questionId);
    const stored = typeof submission === "string" ? submission.slice(0, 500) : JSON.stringify(submission ?? null).slice(0, 500);
    d.prepare("UPDATE question_progress SET attempts = attempts + 1, last_answer = ? WHERE quest_id = ? AND question_id = ?").run(stored, questId, questionId);
    const row = d.prepare("SELECT * FROM question_progress WHERE quest_id = ? AND question_id = ?").get(questId, questionId) as unknown as QuestionRow;
    let xpAwarded = 0;
    let questCompleted = false;
    if (result.correct) {
      if (!row.correct) {
        d.prepare("UPDATE question_progress SET correct = 1, solved_at = ? WHERE quest_id = ? AND question_id = ?").run(now(), questId, questionId);
        logActivity("solve", questId, questionId);
      }
      xpAwarded += award(questId, questionId, "question", questionAward(question.points, row.hints_used, row.revealed === 1));
      const solved = d.prepare("SELECT COUNT(*) AS n FROM question_progress WHERE quest_id = ? AND correct = 1").get(questId) as { n: number };
      if (Number(solved.n) >= q.questions.length) {
        const qr = d.prepare("SELECT status FROM quest_progress WHERE quest_id = ?").get(questId) as { status: string };
        if (qr.status !== "completed") {
          d.prepare("UPDATE quest_progress SET status = 'completed', completed_at = ? WHERE quest_id = ?").run(now(), questId);
          logActivity("complete", questId);
          questCompleted = true;
        }
        xpAwarded += award(questId, "quest", "completion", q.xp);
        const daily = dailyChallengeId();
        if (daily === questId) xpAwarded += award(questId, todayKey(), "daily", 50);
      }
    }
    const newAchievements = questCompleted || result.correct ? evaluateAchievements() : [];
    return { ...result, xpAwarded, questCompleted, newAchievements, attempts: row.attempts };
  });
}

/** Reveals hints one at a time. Each hint opened lowers that question's XP (see questionAward). */
export function takeHint(questId: string, questionId: string, index: number) {
  const q = requireQuest(questId);
  requireUnlocked(q);
  const question = requireQuestion(q, questionId);
  if (!Number.isInteger(index) || index < 0 || index >= question.hints.length) throw new ProgressError("No such hint", 404);
  upsertQuestion(questId, questionId);
  const row = questionRows(questId).get(questionId)!;
  if (index > row.hints_used) throw new ProgressError("Open the earlier hints first", 400);
  if (index === row.hints_used) {
    getDb().prepare("UPDATE question_progress SET hints_used = ? WHERE quest_id = ? AND question_id = ?").run(index + 1, questId, questionId);
    logActivity("hint", questId, questionId);
  }
  return { hints: question.hints.slice(0, Math.max(row.hints_used, index + 1)) };
}

export function solutionText(question: Question): string {
  switch (question.type) {
    case "mcq":
      return question.options[question.answer];
    case "multi":
      return question.answer.map((i) => question.options[i]).join("; ");
    case "truefalse":
      return question.answer ? "True" : "False";
    case "order":
      return question.items.map((s, i) => `${i + 1}. ${s}`).join("\n");
    case "command":
      return question.solution;
    default: {
      const a = Array.isArray(question.answer) ? question.answer[0] : question.answer;
      return question.match === "regex" ? `(pattern) ${a}` : a;
    }
  }
}

/** Reveals the full solution. The question then awards 0 XP but can still be completed. */
export function revealSolution(questId: string, questionId: string) {
  const q = requireQuest(questId);
  requireUnlocked(q);
  const question = requireQuestion(q, questionId);
  upsertQuestion(questId, questionId);
  getDb().prepare("UPDATE question_progress SET revealed = 1 WHERE quest_id = ? AND question_id = ?").run(questId, questionId);
  logActivity("reveal", questId, questionId);
  return { solution: solutionText(question), explanation: question.explanation, hints: question.hints };
}

export function addTime(questId: string, seconds: number) {
  requireQuest(questId);
  const s = Math.max(0, Math.min(120, Math.floor(seconds)));
  getDb().prepare("UPDATE quest_progress SET time_spent_sec = time_spent_sec + ? WHERE quest_id = ?").run(s, questId);
}

/** State for the workspace UI. Explanations are only included for solved or revealed questions. */
export function questProgressView(questId: string) {
  const q = requireQuest(questId);
  const rows = questionRows(questId);
  const qr = allQuestRows().get(questId);
  return {
    status: qr?.status ?? null,
    timeSpentSec: qr?.time_spent_sec ?? 0,
    questions: Object.fromEntries(
      q.questions.map((question) => {
        const r = rows.get(question.id);
        const unlocked = r && (r.correct || r.revealed);
        return [
          question.id,
          {
            attempts: r?.attempts ?? 0,
            correct: !!r?.correct,
            revealed: !!r?.revealed,
            hints: question.hints.slice(0, r?.hints_used ?? 0),
            lastAnswer: r?.correct && question.type === "order" ? JSON.stringify(orderSolution(question)) : (r?.last_answer ?? null),
            explanation: unlocked ? question.explanation : null,
            solution: r?.revealed ? solutionText(question) : null,
          },
        ];
      }),
    ),
  };
}

// ---------------------------------------------------------------- labs

export function loadLabState(questId: string): LabState | null {
  const row = getDb().prepare("SELECT state FROM lab_sessions WHERE quest_id = ?").get(questId) as { state: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.state) as LabState;
  } catch {
    return null;
  }
}

function saveLabState(questId: string, state: LabState) {
  getDb()
    .prepare("INSERT INTO lab_sessions (quest_id, state, updated_at) VALUES (?, ?, ?) ON CONFLICT(quest_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at")
    .run(questId, JSON.stringify(state), now());
}

function labFor(questId: string) {
  const q = requireQuest(questId);
  requireUnlocked(q);
  if (!q.lab) throw new ProgressError("This quest has no lab", 400);
  const env = getLibrary().labs.get(q.lab);
  if (!env) throw new ProgressError("Lab environment missing", 500);
  let state = loadLabState(questId);
  if (!state || state.envId !== env.id) state = createState(env);
  return { env, state };
}

export function labInfo(questId: string) {
  const { env, state } = labFor(questId);
  saveLabState(questId, state);
  return {
    title: env.title,
    description: env.description,
    hostname: env.hostname,
    user: env.user,
    home: env.home,
    cwd: state.cwd,
    motd: env.motd ?? null,
    history: state.history.slice(-50).map((h) => ({ cmd: h.cmd, output: h.output, cwd: h.cwd })),
    files: Object.entries(state.fs)
      .filter(([, n]) => n.type === "file")
      .map(([p]) => p)
      .sort(),
  };
}

export function labExec(questId: string, line: unknown) {
  if (typeof line !== "string") throw new ProgressError("command must be a string", 400);
  const { env, state } = labFor(questId);
  const r = execute(env, state, line);
  saveLabState(questId, state);
  if (state.history.length === 1) logActivity("lab", questId);
  return r;
}

export function labReadFile(questId: string, path: unknown) {
  if (typeof path !== "string" || path.length > 300) throw new ProgressError("invalid path", 400);
  const { env, state } = labFor(questId);
  // Re-use the shell so the file explorer obeys exactly the same simulated permissions as `cat`.
  const r = execute(env, { ...state, history: [] }, `cat '${path.replace(/'/g, "")}'`);
  return { path, content: r.output, ok: r.code === 0 };
}

export function labChat(questId: string, message: unknown, document: unknown) {
  const q = requireQuest(questId);
  requireUnlocked(q);
  if (!q.chatbot) throw new ProgressError("This quest has no chatbot", 400);
  if (typeof message !== "string" || !message.trim() || message.length > 1000) throw new ProgressError("Write a message of up to 1,000 characters.", 400);
  if (document !== undefined && (typeof document !== "string" || document.length > 4000)) throw new ProgressError("The document can be up to 4,000 characters.", 400);
  return chatReply(q.chatbot, message, document);
}

export function labReset(questId: string) {
  const q = requireQuest(questId);
  getDb().prepare("DELETE FROM lab_sessions WHERE quest_id = ?").run(q.id);
}

// ---------------------------------------------------------------- bookmarks / reports

export function bookmarks(): string[] {
  return (getDb().prepare("SELECT quest_id FROM bookmarks ORDER BY created_at DESC").all() as { quest_id: string }[]).map((r) => r.quest_id);
}

export function toggleBookmark(questId: string): boolean {
  requireQuest(questId);
  const d = getDb();
  if (d.prepare("SELECT 1 FROM bookmarks WHERE quest_id = ?").get(questId)) {
    d.prepare("DELETE FROM bookmarks WHERE quest_id = ?").run(questId);
    return false;
  }
  d.prepare("INSERT INTO bookmarks (quest_id, created_at) VALUES (?, ?)").run(questId, now());
  return true;
}

export function addReport(questId: string | null, message: string) {
  const msg = message.trim().slice(0, 2000);
  if (msg.length < 5) throw new ProgressError("Please describe the problem (at least 5 characters).", 400);
  if (questId) requireQuest(questId);
  getDb().prepare("INSERT INTO reports (quest_id, message, created_at) VALUES (?, ?, ?)").run(questId, msg, now());
}

export function listReports() {
  return getDb().prepare("SELECT * FROM reports ORDER BY created_at DESC").all() as { id: number; quest_id: string | null; message: string; created_at: number }[];
}

export function deleteReport(id: number) {
  getDb().prepare("DELETE FROM reports WHERE id = ?").run(id);
}

// ---------------------------------------------------------------- stats

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const todayKey = () => dayKey(now());

export function streak(at = now()): { current: number; best: number; activeToday: boolean } {
  const rows = getDb().prepare("SELECT created_at FROM activity WHERE kind IN ('solve','complete')").all() as { created_at: number }[];
  const days = new Set(rows.map((r) => dayKey(r.created_at)));
  const step = (ts: number, n: number) => {
    const d = new Date(ts);
    d.setDate(d.getDate() - n);
    return dayKey(d.getTime());
  };
  const activeToday = days.has(dayKey(at));
  let current = 0;
  let offset = activeToday ? 0 : 1;
  while (days.has(step(at, offset))) {
    current++;
    offset++;
  }
  // best streak over all recorded days
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    const expected = prev ? dayKey(new Date(new Date(prev + "T12:00:00").getTime() + 86400000).getTime()) : null;
    run = prev && d === expected ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current), activeToday };
}

/** Picks today's daily challenge once and remembers it, so it stays stable all day. */
export function dailyChallengeId(): string | null {
  const key = `daily:${todayKey()}`;
  const d = getDb();
  const row = d.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  const lib = getLibrary();
  if (row && lib.questById.has(JSON.parse(row.value))) return JSON.parse(row.value);
  const statuses = statusMap(lib);
  const pool = lib.quests.filter((q) => statuses.get(q.id) === "available" || statuses.get(q.id) === "started");
  if (!pool.length) return null;
  let h = 0;
  for (const c of todayKey()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pick = pool[h % pool.length].id;
  d.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, JSON.stringify(pick));
  return pick;
}

export function recommendNext(lib: Library = getLibrary()): QuestWithPath | null {
  const statuses = statusMap(lib);
  const rows = allQuestRows();
  const started = lib.quests
    .filter((q) => statuses.get(q.id) === "started")
    .sort((a, b) => (rows.get(b.id)?.last_opened_at ?? 0) - (rows.get(a.id)?.last_opened_at ?? 0));
  if (started.length) return started[0];
  // next available quest in the most recently active path, else first available in path order
  const lastPath = started[0]?.pathId ?? [...rows.values()].sort((a, b) => b.last_opened_at - a.last_opened_at).map((r) => lib.questById.get(r.quest_id)?.pathId)[0];
  const avail = lib.quests.filter((q) => statuses.get(q.id) === "available");
  return avail.find((q) => q.pathId === lastPath) ?? avail[0] ?? null;
}

export function lastOpenedQuest(): string | null {
  const r = getDb().prepare("SELECT quest_id FROM quest_progress WHERE status = 'started' ORDER BY last_opened_at DESC LIMIT 1").get() as { quest_id: string } | undefined;
  return r?.quest_id ?? null;
}

export function pathProgress(lib: Library = getLibrary()) {
  const done = completedSet();
  return lib.paths.map((p) => {
    const completed = p.quests.filter((q) => done.has(q.id)).length;
    return { id: p.id, title: p.title, category: p.category, level: p.level, total: p.quests.length, completed, pct: Math.round((completed / p.quests.length) * 100) };
  });
}

export function recentActivity(limit = 12) {
  const lib = getLibrary();
  const rows = getDb().prepare("SELECT * FROM activity ORDER BY created_at DESC, id DESC LIMIT ?").all(limit) as { id: number; kind: string; quest_id: string | null; detail: string | null; created_at: number }[];
  return rows.map((r) => ({ ...r, questTitle: r.quest_id ? lib.questById.get(r.quest_id)?.title ?? r.quest_id : null }));
}

export function dashboardStats() {
  const lib = getLibrary();
  const rows = allQuestRows();
  const done = completedSet(rows);
  const xp = totalXp();
  const timeSec = [...rows.values()].reduce((n, r) => n + r.time_spent_sec, 0);
  const solved = Number((getDb().prepare("SELECT COUNT(*) AS n FROM question_progress WHERE correct = 1").get() as { n: number }).n);
  const totalQuestions = lib.quests.reduce((n, q) => n + q.questions.length, 0);
  return {
    xp,
    level: levelForXp(xp),
    completedQuests: done.size,
    totalQuests: lib.quests.length,
    completionPct: lib.quests.length ? Math.round((done.size / lib.quests.length) * 1000) / 10 : 0,
    solvedQuestions: solved,
    totalQuestions,
    timeSec,
    streak: streak(),
  };
}

// ---------------------------------------------------------------- achievements

export function achievementContext(): AchievementContext {
  const lib = getLibrary();
  const rows = allQuestRows();
  const done = completedSet(rows);
  const qrows = getDb().prepare("SELECT quest_id, hints_used, revealed, correct FROM question_progress").all() as { quest_id: string; hints_used: number; revealed: number; correct: number }[];
  const assisted = new Set(qrows.filter((r) => r.hints_used > 0 || r.revealed).map((r) => r.quest_id));
  const completedQuests = [...done].map((id) => lib.questById.get(id)).filter((q): q is QuestWithPath => !!q);
  return {
    completed: completedQuests,
    solvedQuestions: qrows.filter((r) => r.correct).length,
    unassistedCompleted: completedQuests.filter((q) => !assisted.has(q.id)).length,
    pathsCompleted: lib.paths.filter((p) => p.quests.every((q) => done.has(q.id))).length,
    xp: totalXp(),
    streak: streak().current,
    dailyDone: Number((getDb().prepare("SELECT COUNT(*) AS n FROM xp_events WHERE reason = 'daily'").get() as { n: number }).n),
  };
}

export function unlockedAchievements(): Map<string, number> {
  const rows = getDb().prepare("SELECT id, unlocked_at FROM achievements").all() as { id: string; unlocked_at: number }[];
  return new Map(rows.map((r) => [r.id, r.unlocked_at]));
}

export function evaluateAchievements(): { id: string; title: string }[] {
  const ctx = achievementContext();
  const have = unlockedAchievements();
  const fresh: { id: string; title: string }[] = [];
  const ins = getDb().prepare("INSERT OR IGNORE INTO achievements (id, unlocked_at) VALUES (?, ?)");
  for (const a of ACHIEVEMENTS) {
    if (!have.has(a.id) && a.test(ctx)) {
      ins.run(a.id, now());
      logActivity("achievement", null, a.id);
      fresh.push({ id: a.id, title: a.title });
    }
  }
  return fresh;
}
