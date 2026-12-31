// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { getLibrary } from "@/lib/content/loader";
import { allQuestRows, statusMap } from "@/lib/progress";
import { getDb } from "@/lib/db";
import { DifficultyBadge, Ports, QuestRow } from "@/components/ui";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: getLibrary().paths.find((p) => p.id === id)?.title ?? "Learning path" };
}

export default async function PathDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lib = getLibrary();
  const path = lib.paths.find((p) => p.id === id);
  if (!path) notFound();
  const statuses = statusMap(lib);
  const rows = allQuestRows();
  const done = path.quests.filter((q) => statuses.get(q.id) === "completed").length;
  const next = path.quests.find((q) => statuses.get(q.id) === "started") ?? path.quests.find((q) => statuses.get(q.id) === "available");
  const minutes = path.quests.reduce((n, q) => n + q.minutes, 0);
  const complete = done === path.quests.length;
  const ids = path.quests.map((q) => q.id);
  const pathXp = complete
    ? Number((getDb().prepare(`SELECT COALESCE(SUM(amount),0) AS n FROM xp_events WHERE quest_id IN (${ids.map(() => "?").join(",")})`).get(...ids) as { n: number }).n)
    : 0;
  const pathTime = path.quests.reduce((n, q) => n + (rows.get(q.id)?.time_spent_sec ?? 0), 0);

  return (
    <div className="stack gap-6">
      <Link href="/paths" className="small muted row gap-1"><ArrowLeft size={14} aria-hidden /> All paths</Link>
      <header className="split">
        <div className="resume">
          <h1>{path.title}</h1>
          <p style={{ maxWidth: "62ch", fontSize: 18 }}>{path.summary}</p>
          {next && <Link className="btn btn-primary" href={`/quests/${next.id}/play`}>{statuses.get(next.id) === "started" ? "Continue" : "Start"}: {next.title}</Link>}
        </div>
        <div className="stack gap-3">
          <div className="port-well"><Ports quests={path.quests} statuses={statuses} /></div>
          <p className="small muted">{done} of {path.quests.length} quests done. The whole path takes about {minutes} minutes and has {path.quests.reduce((n, q) => n + q.questions.length, 0)} graded tasks.</p>
          <DifficultyBadge d={path.level} />
        </div>
      </header>

      {complete && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} aria-hidden />
          <div>
            <strong>Path complete.</strong> You earned {pathXp} XP across {path.quests.length} quests in {Math.round(pathTime / 60)} active minutes. Review any quest below at any time; your answers and explanations are kept.
          </div>
        </div>
      )}

      <div className="split" style={{ marginTop: 12 }}>
        <section>
          <div className="sec-head"><h2>Quests</h2></div>
          <ol className="list">
            {path.quests.map((q) => {
              const s = statuses.get(q.id)!;
              const missing = q.prerequisites.filter((p) => statuses.get(p) !== "completed").map((p) => lib.questById.get(p)?.title ?? p);
              return <li key={q.id}><QuestRow q={q} status={s} note={s === "locked" && missing.length > 0 ? `First finish: ${missing.join(", ")}` : undefined} /></li>;
            })}
          </ol>
        </section>
        <section>
          <div className="sec-head"><h2>What you will learn</h2></div>
          <ul className="prose" style={{ margin: "12px 0 0", fontSize: 15 }}>{path.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
        </section>
      </div>
    </div>
  );
}
