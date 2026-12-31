// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { getLibrary } from "@/lib/content/loader";
import { bookmarks, statusMap } from "@/lib/progress";
import { filterQuests, snippet, type QuestFilters } from "@/lib/search";
import { QuestRow } from "@/components/ui";
import { LibraryFilters } from "./LibraryFilters";

export const metadata = { title: "Quest Library" };

export default async function QuestLibrary({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f: QuestFilters = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const lib = getLibrary();
  const statuses = statusMap(lib);
  const marks = new Set(bookmarks());
  const results = filterQuests(lib.quests, statuses, marks, f);
  const tagCounts = new Map<string, number>();
  for (const q of lib.quests) for (const t of q.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
  const topics = [...tagCounts.entries()].filter(([, n]) => n >= 2).sort((a, b) => a[0].localeCompare(b[0])).map(([t]) => t);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Quest library</h1>
          <p>All {lib.quests.length} quests. Search looks through titles, topics and the lessons themselves.</p>
        </div>
      </div>
      <LibraryFilters topics={topics} paths={lib.paths.map((p) => ({ id: p.id, title: p.title }))} />
      <p className="sec-head" style={{ marginTop: 28 }} data-testid="result-count">
        {results.length} quest{results.length === 1 ? "" : "s"}{f.q ? ` matching “${f.q}”` : ""}
      </p>
      {results.length === 0 ? (
        <div className="empty" style={{ paddingInline: 0 }}>
          <h2>No quests match these filters</h2>
          <p>Try removing a filter or searching for a broader term such as “linux”, “http” or “logs”.</p>
        </div>
      ) : (
        <ul className="list">
          {results.map((q) => (
            <li key={q.id}><QuestRow q={q} status={statuses.get(q.id)!} note={(f.q && snippet(q, f.q)) || (marks.has(q.id) ? "Bookmarked" : undefined)} /></li>
          ))}
        </ul>
      )}
    </div>
  );
}
