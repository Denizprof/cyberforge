// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contentStats, loadLibraryFrom } from "@/lib/content/loader";
import { labProblems } from "@/lib/content/qa";
import { LearningPath } from "@/lib/content/schema";

const lib = loadLibraryFrom(path.join(process.cwd(), "content"));

describe("content library", () => {
  it("has no schema or reference errors", () => {
    expect(lib.errors).toEqual([]);
  });

  it("every terminal task and lab-verified answer is solvable in a fresh lab", () => {
    expect(labProblems(lib)).toEqual([]);
  });

  it("meets the minimum content targets", () => {
    const s = contentStats(lib);
    expect(s.paths).toBeGreaterThanOrEqual(20);
    expect(s.quests).toBeGreaterThanOrEqual(100);
    expect(s.questions).toBeGreaterThanOrEqual(500);
    expect(s.hints).toBeGreaterThanOrEqual(100);
    expect(s.labQuests).toBeGreaterThanOrEqual(20);
    expect(s.ctf).toBeGreaterThanOrEqual(15);
    expect(s.investigations).toBeGreaterThanOrEqual(10);
  });

  it("every quest has a lesson, example, objectives and explanations", () => {
    for (const q of lib.quests) {
      expect(q.lesson.length, q.id).toBeGreaterThan(50);
      expect(q.example.length, q.id).toBeGreaterThan(10);
      for (const x of q.questions) expect(x.explanation.length, `${q.id}/${x.id}`).toBeGreaterThan(0);
    }
  });

  it("rejects invalid content", () => {
    const bad = LearningPath.safeParse({ id: "Bad Id", title: "x", order: 1, level: "expert", category: "c", summary: "s", objectives: [], quests: [] });
    expect(bad.success).toBe(false);
  });
});
