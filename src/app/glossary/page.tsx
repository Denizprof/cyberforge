// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { getLibrary } from "@/lib/content/loader";
import { GlossaryList } from "./GlossaryList";

export const metadata = { title: "Glossary" };

export default function Glossary() {
  const lib = getLibrary();
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Glossary</h1>
          <p>{lib.glossary.length} cybersecurity terms explained in plain language. Related quests are linked where available.</p>
        </div>
      </div>
      <GlossaryList
        entries={lib.glossary.map((g) => ({
          ...g,
          quests: lib.quests.filter((q) => q.tags.some((t) => t.toLowerCase() === g.term.toLowerCase()) || q.title.toLowerCase().includes(g.term.toLowerCase())).slice(0, 3).map((q) => ({ id: q.id, title: q.title })),
        }))}
      />
    </div>
  );
}
