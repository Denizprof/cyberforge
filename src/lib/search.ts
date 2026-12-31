// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { QuestWithPath } from "./content/loader";
import type { QuestStatus } from "./progress";

export interface QuestFilters {
  q?: string;
  topic?: string;
  difficulty?: string;
  type?: string;
  status?: string;
  path?: string;
  duration?: string; // "short" (<=15) | "medium" (16-30) | "long" (>30)
  bookmarked?: string; // "1"
  sort?: string; // "path" | "title" | "duration" | "xp" | "difficulty" | "relevance"
}

const DIFF_ORDER = { beginner: 0, intermediate: 1, advanced: 2 } as const;

function strip(md: string) {
  return md.replace(/```[\s\S]*?```/g, " ").replace(/[#*_`>|[\]()-]/g, " ");
}

/** Relevance score for a free-text query across title, tags, summary and lesson text. 0 = no match. */
export function scoreQuest(q: QuestWithPath, query: string): number {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  if (!terms.length) return 1;
  const title = q.title.toLowerCase();
  const tags = q.tags.join(" ").toLowerCase();
  const summary = q.summary.toLowerCase();
  const body = strip(q.lesson + " " + q.example + " " + q.objectives.join(" ")).toLowerCase();
  let score = 0;
  for (const t of terms) {
    let s = 0;
    if (title.includes(t)) s += 10;
    if (tags.includes(t)) s += 6;
    if (summary.includes(t)) s += 4;
    if (q.pathTitle.toLowerCase().includes(t)) s += 2;
    if (body.includes(t)) s += 1;
    if (s === 0) return 0; // every term must match somewhere
    score += s;
  }
  return score;
}

/** Returns a short snippet of lesson text around the first query term, for search results. */
export function snippet(q: QuestWithPath, query: string): string | null {
  const t = query.toLowerCase().split(/\s+/).filter(Boolean)[0];
  if (!t) return null;
  const body = strip(q.lesson).replace(/\s+/g, " ");
  const i = body.toLowerCase().indexOf(t);
  if (i < 0) return null;
  return (i > 40 ? "…" : "") + body.slice(Math.max(0, i - 40), i + 100).trim() + "…";
}

export function filterQuests(quests: QuestWithPath[], statuses: Map<string, QuestStatus>, bookmarks: Set<string>, f: QuestFilters) {
  const query = (f.q ?? "").trim().slice(0, 100);
  let out = quests
    .map((q) => ({ q, score: query ? scoreQuest(q, query) : 1 }))
    .filter(({ q, score }) => {
      if (score === 0) return false;
      if (f.topic && !q.tags.includes(f.topic)) return false;
      if (f.difficulty && q.difficulty !== f.difficulty) return false;
      if (f.type && q.type !== f.type) return false;
      if (f.path && q.pathId !== f.path) return false;
      if (f.status) {
        const s = statuses.get(q.id);
        if (f.status === "todo" ? s === "completed" : s !== f.status) return false;
      }
      if (f.bookmarked === "1" && !bookmarks.has(q.id)) return false;
      if (f.duration === "short" && q.minutes > 15) return false;
      if (f.duration === "medium" && (q.minutes <= 15 || q.minutes > 30)) return false;
      if (f.duration === "long" && q.minutes <= 30) return false;
      return true;
    });
  const sort = f.sort ?? (query ? "relevance" : "path");
  out = out.sort((a, b) => {
    switch (sort) {
      case "relevance":
        return b.score - a.score;
      case "title":
        return a.q.title.localeCompare(b.q.title);
      case "duration":
        return a.q.minutes - b.q.minutes;
      case "xp":
        return b.q.xp - a.q.xp;
      case "difficulty":
        return DIFF_ORDER[a.q.difficulty] - DIFF_ORDER[b.q.difficulty];
      default:
        return 0; // library order = path order, then quest order
    }
  });
  return out.map((x) => x.q);
}
