// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";

const SELECTS = [
  { key: "difficulty", label: "Difficulty", options: [["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"]] },
  { key: "type", label: "Type", options: [["lesson", "Lesson"], ["lab", "Lab"], ["investigation", "Investigation"], ["ctf", "CTF"], ["coding", "Coding"]] },
  { key: "status", label: "Status", options: [["available", "Not started"], ["started", "In progress"], ["completed", "Completed"], ["todo", "Not completed"], ["locked", "Locked"]] },
  { key: "duration", label: "Duration", options: [["short", "≤ 15 min"], ["medium", "16–30 min"], ["long", "> 30 min"]] },
  { key: "sort", label: "Sort", options: [["path", "Curriculum order"], ["relevance", "Relevance"], ["title", "Title"], ["difficulty", "Difficulty"], ["duration", "Shortest first"], ["xp", "Most XP"]] },
] as const;

export function LibraryFilters({ topics, paths }: { topics: string[]; paths: { id: string; title: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");

  useEffect(() => setQ(sp.get("q") ?? ""), [sp]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  const active = [...sp.keys()].filter((k) => k !== "sort").length > 0;

  return (
    <div className="stack gap-3">
      <form
        className="search-box"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", q.trim());
        }}
      >
        <Search size={15} aria-hidden />
        <label htmlFor="lib-search" className="sr-only">Search quests</label>
        <input id="lib-search" className="input" value={q} maxLength={100} placeholder="Search quests, tags and lesson text, then press Enter" onChange={(e) => setQ(e.target.value)} />
      </form>
      <div className="filters">
        {SELECTS.map((s) => (
          <div key={s.key} className="field">
            <label htmlFor={`f-${s.key}`}>{s.label}</label>
            <select id={`f-${s.key}`} className="select" value={sp.get(s.key) ?? ""} onChange={(e) => set(s.key, e.target.value)}>
              <option value="">{s.key === "sort" ? "Default" : "Any"}</option>
              {s.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        ))}
        <div className="field">
          <label htmlFor="f-topic">Topic</label>
          <select id="f-topic" className="select" value={sp.get("topic") ?? ""} onChange={(e) => set("topic", e.target.value)}>
            <option value="">Any</option>
            {topics.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-path">Learning path</label>
          <select id="f-path" className="select" value={sp.get("path") ?? ""} onChange={(e) => set("path", e.target.value)}>
            <option value="">Any</option>
            {paths.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
      </div>
      <div className="row gap-2 wrap">
        <button type="button" className="chip" aria-pressed={sp.get("bookmarked") === "1"} onClick={() => set("bookmarked", sp.get("bookmarked") === "1" ? "" : "1")}>
          Bookmarked only
        </button>
        {active && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => router.replace(pathname)}>
            <X size={14} aria-hidden /> Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
