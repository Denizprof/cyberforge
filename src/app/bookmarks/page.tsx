// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { getLibrary } from "@/lib/content/loader";
import { bookmarks, statusMap } from "@/lib/progress";
import { QuestRow } from "@/components/ui";

export const metadata = { title: "Bookmarks" };

export default function Bookmarks() {
  const lib = getLibrary();
  const statuses = statusMap(lib);
  const ids = bookmarks().filter((id) => lib.questById.has(id));
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Bookmarks</h1>
          <p>Quests you saved for later.</p>
        </div>
      </div>
      {ids.length === 0 ? (
        <div className="card empty">
          <h2>No bookmarks yet</h2>
          <p>Open any quest and press <strong>Bookmark</strong> to keep it here.</p>
          <p style={{ marginTop: 12 }}><Link className="btn" href="/quests">Browse the quest library</Link></p>
        </div>
      ) : (
        <ul className="list" style={{ borderTop: "2px solid var(--ink)" }}>
          {ids.map((id) => <li key={id}><QuestRow q={lib.questById.get(id)!} status={statuses.get(id)!} /></li>)}
        </ul>
      )}
    </div>
  );
}
