// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { getLibrary } from "@/lib/content/loader";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { allQuestRows, dashboardStats, pathProgress, recentActivity, unlockedAchievements } from "@/lib/progress";
import { getDb } from "@/lib/db";
import { formatDuration, Progress, StatusDot, timeAgo } from "@/components/ui";

export const metadata = { title: "Progress & Achievements" };

export default function ProgressPage() {
  const lib = getLibrary();
  const stats = dashboardStats();
  const paths = pathProgress(lib);
  const unlocked = unlockedAchievements();
  const rows = allQuestRows();
  const completed = [...rows.values()].filter((r) => r.status === "completed").sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0));
  const xpByQuest = new Map((getDb().prepare("SELECT quest_id, SUM(amount) AS xp FROM xp_events GROUP BY quest_id").all() as { quest_id: string; xp: number }[]).map((r) => [r.quest_id, Number(r.xp)]));
  const history = recentActivity(30);
  const hintsUsed = Number((getDb().prepare("SELECT COALESCE(SUM(hints_used),0) AS n FROM question_progress").get() as { n: number }).n);
  const attempts = Number((getDb().prepare("SELECT COALESCE(SUM(attempts),0) AS n FROM question_progress").get() as { n: number }).n);

  return (
    <div className="stack gap-6">
      <div className="page-head">
        <div>
          <h1>Progress &amp; achievements</h1>
        </div>
      </div>
      <div className="stack gap-3">
        <dl className="facts">
          <div><dt>Level, {stats.xp.toLocaleString("en-US")} XP in total</dt><dd>{stats.level.level}</dd></div>
          <div><dt>Quests finished</dt><dd>{stats.completedQuests} of {stats.totalQuests}</dd></div>
          <div><dt>Right answers, {hintsUsed} hint{hintsUsed === 1 ? "" : "s"} used</dt><dd>{stats.solvedQuestions} of {attempts} tries</dd></div>
          <div><dt>Streak, best {stats.streak.best}</dt><dd>{stats.streak.current} day{stats.streak.current === 1 ? "" : "s"}</dd></div>
          <div><dt>Time spent learning</dt><dd>{formatDuration(stats.timeSec)}</dd></div>
        </dl>
        <Progress pct={stats.level.progress * 100} label={`Progress to level ${stats.level.level + 1}`} />
        <p className="small muted">{(stats.level.next - stats.xp).toLocaleString("en-US")} XP to level {stats.level.level + 1}</p>
      </div>

      <section>
        <div className="sec-head"><h2>Achievements</h2><span className="small muted">{unlocked.size} of {ACHIEVEMENTS.length}</span></div>
        <ul className="achievements">
          {ACHIEVEMENTS.map((a) => (
            <li key={a.id} className="achievement">
              <StatusDot s={unlocked.has(a.id) ? "completed" : "available"} />
              <div>
                <div>{a.title}</div>
                <div className="small muted">{a.description}</div>
                {unlocked.has(a.id) && <div className="tiny faint">{new Date(unlocked.get(a.id)!).toLocaleDateString()}</div>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-2" style={{ gap: "40px 56px" }}>
        <section>
          <div className="sec-head"><h2>Learning paths</h2></div>
          <ul className="list">
            {paths.map((p) => (
              <li key={p.id}>
                <Link href={`/paths/${p.id}`} className="list-item">
                  <div className="grow stack gap-1"><div className="row between small"><span>{p.title}</span><span className="faint">{p.completed}/{p.total}</span></div><Progress pct={p.pct} label={p.title} /></div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <div className="stack" style={{ gap: 40 }}>
          <section>
            <div className="sec-head"><h2>Completed quests</h2></div>
            {completed.length === 0 ? <p className="muted" style={{ paddingTop: 14 }}>No completed quests yet. <Link className="link" href="/">Start learning</Link>.</p> : (
              <ul className="list" style={{ maxHeight: 420, overflowY: "auto" }}>
                {completed.map((r) => (
                  <li key={r.quest_id}>
                    <Link href={`/quests/${r.quest_id}/play`} className="list-item small">
                      <span className="grow">{lib.questById.get(r.quest_id)?.title ?? r.quest_id}</span>
                      <span className="badge">{xpByQuest.get(r.quest_id) ?? 0} XP</span>
                      <span className="tiny faint">{r.completed_at ? timeAgo(r.completed_at) : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <div className="sec-head"><h2>Learning history</h2></div>
            {history.length === 0 ? <p className="muted" style={{ paddingTop: 14 }}>Your history will appear here.</p> : (
              <ul className="list" style={{ maxHeight: 360, overflowY: "auto" }}>
                {history.map((h) => (
                  <li key={h.id} className="list-item small">
                    <span className="badge" style={{ width: 92 }}>{h.kind}</span>
                    <span className="grow">{h.kind === "achievement" ? ACHIEVEMENTS.find((a) => a.id === h.detail)?.title : h.questTitle}</span>
                    <span className="tiny faint">{new Date(h.created_at).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
