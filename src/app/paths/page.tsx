// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { getLibrary } from "@/lib/content/loader";
import { statusMap } from "@/lib/progress";
import { DifficultyBadge, Ports } from "@/components/ui";

export const metadata = { title: "Learning Paths" };

export default function Paths() {
  const lib = getLibrary();
  const statuses = statusMap(lib);
  const categories = [...new Set(lib.paths.map((p) => p.category))];
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Learning paths</h1>
          <p>{lib.paths.length} paths, each a short series of quests that starts with the basics and ends with hands-on work. Finishing a quest unlocks the ones that build on it.</p>
        </div>
      </div>
      <div className="stack" style={{ gap: 40 }}>
        {categories.map((cat) => (
          <section key={cat}>
            <div className="sec-head"><h2>{cat}</h2></div>
            <ul className="list">
              {lib.paths.filter((p) => p.category === cat).map((p) => {
                const hours = Math.round(p.quests.reduce((n, q) => n + q.minutes, 0) / 6) / 10;
                return (
                  <li key={p.id}>
                    <Link href={`/paths/${p.id}`} className="path-row" data-testid={`path-${p.id}`}>
                      <div><div className="title">{p.title}</div><div className="small muted">{p.summary}</div></div>
                      <span className="port-well"><Ports quests={p.quests} statuses={statuses} /></span>
                      <span className="small muted">about {hours} h</span>
                      <DifficultyBadge d={p.level} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
