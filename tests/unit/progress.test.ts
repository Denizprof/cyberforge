// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cyberforge-test-"));
process.env.CYBERFORGE_DATA_DIR = dir;

const { closeDb } = await import("@/lib/db");
const p = await import("@/lib/progress");
const { orderSolution } = await import("@/lib/grading");
const { exportBackup, importBackup, resetProgress } = await import("@/lib/backup");
const { getLibrary } = await import("@/lib/content/loader");
const { filterQuests } = await import("@/lib/search");

const lib = getLibrary();
const quest = lib.questById.get("cia-triad")!;

function solveAll(id: string) {
  const q = lib.questById.get(id)!;
  for (const x of q.questions) {
    if (x.type === "command") continue;
    const ans = x.type === "order" ? orderSolution(x) : Array.isArray(x.answer) && x.type !== "multi" ? x.answer[0] : x.answer;
    p.submitAnswer(id, x.id, ans);
  }
}

beforeEach(() => resetProgress(true));
afterAll(() => {
  closeDb();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("progress and XP", () => {
  it("awards XP once per question and completes the quest", () => {
    const first = p.submitAnswer("cia-triad", "q1", 2);
    expect(first.correct).toBe(true);
    expect(first.xpAwarded).toBe(10);
    const again = p.submitAnswer("cia-triad", "q1", 2);
    expect(again.xpAwarded).toBe(0);
    solveAll("cia-triad");
    expect(p.allQuestRows().get("cia-triad")?.status).toBe("completed");
    const pts = quest.questions.reduce((n, q) => n + q.points, 0);
    expect(p.totalXp()).toBe(pts + quest.xp + (p.dailyChallengeId() === "cia-triad" ? 50 : 0));
    solveAll("cia-triad");
    expect(p.totalXp()).toBe(pts + quest.xp + (p.dailyChallengeId() === "cia-triad" ? 50 : 0));
  });

  it("wrong answers cost nothing and hints reduce the award", () => {
    expect(p.submitAnswer("cia-triad", "q1", 0).correct).toBe(false);
    expect(p.totalXp()).toBe(0);
    p.takeHint("cia-triad", "q1", 0);
    expect(p.submitAnswer("cia-triad", "q1", 2).xpAwarded).toBe(8);
  });

  it("revealing gives 0 XP but still allows completion", () => {
    const r = p.revealSolution("cia-triad", "q2");
    expect(r.solution).toBe("Integrity");
    expect(p.submitAnswer("cia-triad", "q2", 1).xpAwarded).toBe(0);
  });

  it("enforces prerequisites unless unlocked in settings", () => {
    expect(() => p.submitAnswer("threat-actors", "q1", 1)).toThrow(/locked/);
    solveAll("cia-triad");
    expect(p.submitAnswer("threat-actors", "q1", 1).correct).toBe(true);
    expect(() => p.openQuest("attack-lifecycle")).toThrow(/locked/);
    p.saveSettings({ ignorePrerequisites: true });
    expect(() => p.openQuest("attack-lifecycle")).not.toThrow();
  });

  it("grades command tasks against lab history", () => {
    expect(p.submitAnswer("linux-first-steps", "q1", null).correct).toBe(false);
    p.labExec("linux-first-steps", "pwd");
    expect(p.submitAnswer("linux-first-steps", "q1", null).correct).toBe(true);
  });

  it("unlocks achievements from real data", () => {
    solveAll("cia-triad");
    const ids = [...p.unlockedAchievements().keys()];
    expect(ids).toContain("first-answer");
    expect(ids).toContain("first-quest");
  });

  it("persists across database reconnects", () => {
    solveAll("cia-triad");
    const xp = p.totalXp();
    closeDb();
    expect(p.totalXp()).toBe(xp);
  });

  it("rejects invalid input", () => {
    expect(() => p.submitAnswer("nope", "q1", 1)).toThrow(/not found/);
    expect(() => p.submitAnswer("cia-triad", "q1", "two")).toThrow();
    expect(() => p.labExec("cia-triad", "ls")).toThrow(/no lab/);
    expect(() => p.addReport(null, "x")).toThrow();
  });
});

describe("backup and restore", () => {
  it("round-trips progress and rejects malformed backups", () => {
    solveAll("cia-triad");
    p.toggleBookmark("xss");
    const backup = exportBackup();
    const xp = p.totalXp();
    resetProgress(true);
    expect(p.totalXp()).toBe(0);
    importBackup(JSON.parse(JSON.stringify(backup)));
    expect(p.totalXp()).toBe(xp);
    expect(p.bookmarks()).toContain("xss");
    expect(() => importBackup({ app: "other" })).toThrow(/Invalid backup/);
    const evil = JSON.parse(JSON.stringify(backup));
    evil.tables.bookmarks = [{ quest_id: "a", created_at: 1, "x); DROP TABLE settings; --": 1 }];
    importBackup(evil);
    expect(p.bookmarks()).toEqual(["a"]);
  });
});

describe("search and filters", () => {
  it("searches lesson text and filters by fields", () => {
    const statuses = p.statusMap(lib);
    const res = filterQuests(lib.quests, statuses, new Set(), { q: "kill chain" });
    expect(res[0].id).toBe("attack-lifecycle");
    const ctf = filterQuests(lib.quests, statuses, new Set(), { type: "ctf" });
    expect(ctf.length).toBe(lib.quests.filter((q) => q.type === "ctf").length);
    const marked = filterQuests(lib.quests, statuses, new Set(["xss"]), { bookmarked: "1" });
    expect(marked.map((q) => q.id)).toEqual(["xss"]);
    expect(filterQuests(lib.quests, statuses, new Set(), { q: "zzzznotaword" })).toEqual([]);
  });
});
