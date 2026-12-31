// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";

interface Entry { term: string; definition: string; related: string[]; quests: { id: string; title: string }[] }

export function GlossaryList({ entries }: { entries: Entry[] }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? entries.filter((e) => e.term.toLowerCase().includes(t) || e.definition.toLowerCase().includes(t)) : entries;
  }, [q, entries]);
  const letters = [...new Set(filtered.map((e) => e.term[0].toUpperCase()))];
  return (
    <div className="stack gap-6">
      <div className="search-box" style={{ maxWidth: 420 }}>
        <Search size={15} aria-hidden />
        <label htmlFor="g-search" className="sr-only">Filter glossary</label>
        <input id="g-search" className="input" placeholder="Filter terms…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {filtered.length === 0 && <div className="card empty"><h2>No matching terms</h2><p>Try a shorter search.</p></div>}
      {letters.map((l) => (
        <section key={l}>
          <div className="sec-head"><h2>{l}</h2></div>
          <dl style={{ margin: 0 }}>
            {filtered.filter((e) => e.term[0].toUpperCase() === l).map((e, i) => (
              <div key={e.term} id={e.term.toLowerCase().replace(/\W+/g, "-")} style={{ padding: "14px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
                <dt style={{ fontWeight: 650 }}>{e.term}</dt>
                <dd style={{ margin: "2px 0 0", maxWidth: "76ch" }}>{e.definition}</dd>
                {(e.related.length > 0 || e.quests.length > 0) && (
                  <dd className="small" style={{ margin: "6px 0 0" }}>
                    {e.related.length > 0 && <span className="faint">See also: {e.related.join(", ")}. </span>}
                    {e.quests.map((x) => <Link key={x.id} className="link" style={{ marginRight: 10 }} href={`/quests/${x.id}`}>{x.title}</Link>)}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
