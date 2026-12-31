// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Lock } from "lucide-react";
import { getLibrary } from "@/lib/content/loader";
import { bookmarks, questionRows, statusMap } from "@/lib/progress";
import { DifficultyBadge, Markdown, StatusDot, TypeBadge } from "@/components/ui";
import { BookmarkButton, ReportButton } from "@/components/QuestActions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: getLibrary().questById.get(id)?.title ?? "Quest" };
}

export default async function QuestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lib = getLibrary();
  const q = lib.questById.get(id);
  if (!q) notFound();
  const statuses = statusMap(lib);
  const status = statuses.get(q.id)!;
  const solved = [...questionRows(q.id).values()].filter((r) => r.correct).length;
  const marked = bookmarks().includes(q.id);
  const lab = q.lab ? lib.labs.get(q.lab) : null;

  return (
    <div className="stack gap-6">
      <Link href={`/paths/${q.pathId}`} className="small muted row gap-1"><ArrowLeft size={14} aria-hidden /> {q.pathTitle}</Link>
      <header className="split">
        <div className="resume">
          <h1>{q.title}</h1>
          <p style={{ maxWidth: "62ch", fontSize: 18 }}>{q.summary}</p>
          <div className="row gap-2 wrap">
            {status === "locked" ? (
              <button className="btn" disabled><Lock size={15} aria-hidden /> Locked</button>
            ) : (
              <Link className="btn btn-primary" href={`/quests/${q.id}/play`} data-testid="start-quest">
                {status === "completed" ? "Review this quest" : status === "started" ? "Continue this quest" : "Start this quest"}
              </Link>
            )}
            <BookmarkButton questId={q.id} initial={marked} />
            <ReportButton questId={q.id} />
          </div>
        </div>
        <dl className="facts side">
          <div><dt>Time</dt><dd>{q.minutes} min</dd></div>
          <div><dt>Tasks solved</dt><dd>{solved} of {q.questions.length}</dd></div>
          <div><dt>Worth up to</dt><dd>{q.xp + q.questions.reduce((n, x) => n + x.points, 0)} XP</dd></div>
          <div><dt><TypeBadge t={q.type} /></dt><dd style={{ fontWeight: 400 }}><DifficultyBadge d={q.difficulty} /></dd></div>
        </dl>
      </header>

      {status === "locked" && (
        <div className="alert alert-warn">
          <Lock size={16} aria-hidden />
          <div>
            Complete these quests first:{" "}
            {q.prerequisites.filter((p) => statuses.get(p) !== "completed").map((p, i) => (
              <span key={p}>{i > 0 && ", "}<Link className="link" href={`/quests/${p}`}>{lib.questById.get(p)?.title}</Link></span>
            ))}
            . You can also unlock everything in <Link className="link" href="/settings">Settings</Link>.
          </div>
        </div>
      )}

      <div className="split">
        <section>
          <div className="sec-head"><h2>From the lesson</h2></div>
          <div style={{ paddingTop: 14 }}><Markdown>{q.lesson.split("\n").slice(0, 8).join("\n")}</Markdown></div>
          <p className="small muted" style={{ marginTop: 14 }}>The quest itself has the full lesson, a worked example and {q.questions.length} tasks{lab ? `, with a simulated machine to try things on (${lab.title})` : ""}.</p>
        </section>
        <div className="stack" style={{ gap: 32 }}>
          <section>
            <div className="sec-head"><h2>You will learn to</h2></div>
            <ul className="prose" style={{ margin: "12px 0 0", fontSize: 15 }}>{q.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
          </section>
          {q.prerequisites.length > 0 && (
            <section>
              <div className="sec-head"><h2>Do these first</h2></div>
              <ul className="list">{q.prerequisites.map((p) => <li key={p} className="list-item"><StatusDot s={statuses.get(p)!} /><Link className="link" href={`/quests/${p}`}>{lib.questById.get(p)?.title}</Link></li>)}</ul>
            </section>
          )}
          {q.related.length > 0 && (
            <section>
              <div className="sec-head"><h2>Related quests</h2></div>
              <ul className="list">{q.related.map((r) => <li key={r} className="list-item"><Link className="link" href={`/quests/${r}`}>{lib.questById.get(r)?.title}</Link></li>)}</ul>
            </section>
          )}
          {q.references.length > 0 && (
            <section>
              <div className="sec-head"><h2>Further reading</h2></div>
              <ul className="list">{q.references.map((r) => <li key={r.url} className="list-item"><a className="link" href={r.url} target="_blank" rel="noopener noreferrer">{r.title} <ExternalLink size={13} aria-label="(opens online)" /></a></li>)}</ul>
            </section>
          )}
          <p className="row gap-3 wrap">{q.tags.map((t) => <Link key={t} href={`/quests?topic=${encodeURIComponent(t)}`} className="badge badge-outline">{t}</Link>)}</p>
        </div>
      </div>
    </div>
  );
}
