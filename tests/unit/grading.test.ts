// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { describe, expect, it } from "vitest";
import { grade, InvalidSubmission, levelForXp, normalizeAnswer, questionAward, toPublicQuestion } from "@/lib/grading";
import type { Question } from "@/lib/content/schema";

const base = { prompt: "p", hints: ["h1"], explanation: "because", points: 10 };

describe("normalizeAnswer", () => {
  it("trims, lowercases, collapses whitespace and strips quotes/trailing dots", () => {
    expect(normalizeAnswer('  "Hello   World."  ')).toBe("hello world");
  });
});

describe("grade", () => {
  it("grades multiple choice", () => {
    const q = { ...base, id: "a", type: "mcq", options: ["x", "y"], answer: 1 } as Question;
    expect(grade(q, 1).correct).toBe(true);
    const wrong = grade(q, 0);
    expect(wrong.correct).toBe(false);
    expect(wrong.explanation).toBeUndefined();
    expect(() => grade(q, "1")).toThrow(InvalidSubmission);
  });

  it("grades multi-select regardless of order and reports wrong counts", () => {
    const q = { ...base, id: "b", type: "multi", options: ["a", "b", "c"], answer: [0, 2] } as Question;
    expect(grade(q, [2, 0]).correct).toBe(true);
    expect(grade(q, [0]).partial).toMatch(/2 correct/);
  });

  it("grades true/false", () => {
    const q = { ...base, id: "c", type: "truefalse", answer: false } as Question;
    expect(grade(q, false).correct).toBe(true);
    expect(() => grade(q, "false")).toThrow();
  });

  it("normalizes short answers but flags are exact", () => {
    const s = { ...base, id: "d", type: "short", answer: ["Non-repudiation"] } as Question;
    expect(grade(s, "  non-repudiation. ").correct).toBe(true);
    const f = { ...base, id: "e", type: "flag", answer: "CF{Abc}" } as Question;
    expect(grade(f, "CF{Abc}").correct).toBe(true);
    expect(grade(f, "cf{abc}").correct).toBe(false);
    expect(grade(f, "abc").feedback).toMatch(/CF\{/);
  });

  it("supports anchored regex answers", () => {
    const q = { ...base, id: "f", type: "short", answer: ["4\\d"], match: "regex" } as Question;
    expect(grade(q, "42").correct).toBe(true);
    expect(grade(q, "142").correct).toBe(false);
  });

  it("grades ordering and rejects malformed orders", () => {
    const q = { ...base, id: "g", type: "order", items: ["one", "two", "three"] } as Question;
    const shown = (toPublicQuestion(q) as { items: { key: number; text: string }[] }).items;
    const solution = ["one", "two", "three"].map((text) => shown.find((i) => i.text === text)!.key);
    expect(grade(q, solution).correct).toBe(true);
    expect(grade(q, [solution[1], solution[0], solution[2]]).correct).toBe(false);
    expect(() => grade(q, [0, 0, 2])).toThrow();
  });

  it("rejects oversized text", () => {
    const q = { ...base, id: "h", type: "short", answer: "x" } as Question;
    expect(grade(q, "x".repeat(5000)).correct).toBe(false);
  });
});

describe("public questions", () => {
  it("never expose answers and shuffle order items", () => {
    const q = { ...base, id: "ord", type: "order", items: ["a", "b", "c", "d"] } as Question;
    const pub = toPublicQuestion(q) as { items: { key: number; text: string }[] };
    expect(JSON.stringify(pub)).not.toContain("explanation");
    // keys only number the positions on screen, so sorting by them must not give the solution
    expect(pub.items.map((i) => i.key)).toEqual([0, 1, 2, 3]);
    expect(pub.items.map((i) => i.text)).not.toEqual(["a", "b", "c", "d"]);
    const mcq = toPublicQuestion({ ...base, id: "m", type: "mcq", options: ["a", "b"], answer: 1 } as Question);
    expect("answer" in mcq).toBe(false);
  });
});

describe("XP rules", () => {
  it("reduces awards for hints and zeroes them on reveal", () => {
    expect(questionAward(10, 0, false)).toBe(10);
    expect(questionAward(10, 1, false)).toBe(8);
    expect(questionAward(10, 9, false)).toBe(3);
    expect(questionAward(10, 0, true)).toBe(0);
  });
  it("computes levels", () => {
    expect(levelForXp(0).level).toBe(1);
    expect(levelForXp(150).level).toBe(2);
    expect(levelForXp(449).level).toBe(2);
    expect(levelForXp(450).level).toBe(3);
  });
});
