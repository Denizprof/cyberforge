// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLibrary } from "@/lib/content/loader";
import { ACHIEVEMENTS } from "@/lib/achievements";
import {
  dailyChallengeId, dashboardStats, questionRows, getSettings, lastOpenedQuest, recentActivity, recommendNext,
  statusMap, unlockedAchievements, dayKey,
} from "@/lib/progress";
import { getDb } from "@/lib/db";
import { DifficultyBadge, formatDuration, PortKey, Ports, StatusDot, timeAgo, TypeBadge } from "@/components/ui";

const ACTIVITY_LABEL: Record<string, string> = {
  start: "Started", solve: "Answered a question in", complete: "Completed", hint: "Opened a hint in", reveal: "Revealed a solution in", lab: "Opened the lab in", achievement: "Unlocked achievement",
};

export default function Dashboard() {
  const settings = getSettings();
  if (!settings.onboarded) redirect("/onboarding");
  const lib = getLibrary();
  const stats = dashboardStats();
  const statuses = statusMap(lib);
  const next = recommendNext(lib);
  const resumeId = lastOpenedQuest();
  const resume = resumeId ? lib.questById.get(resumeId) : null;
  const dailyId = dailyChallengeId();
  const daily = dailyId ? lib.questById.get(dailyId) : null;
  const categories = [...new Set(lib.paths.map((p) => p.category))];
  const activity = recentActivity(8);
  const unlocked = unlockedAchievements();
  const recentAch = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).sort((a, b) => unlocked.get(b.id)! - unlocked.get(a.id)!).slice(0, 3);
  const nextAch = ACHIEVEMENTS.filter((a) => !unlocked.has(a.id)).slice(0, 3 - Math.min(3, recentAch.length));

  // 28-day activity heat map from real activity rows
  const since = Date.now() - 27 * 86400000;
  const rows = getDb().prepare("SELECT created_at FROM activity WHERE kind IN ('solve','complete') AND created_at >= ?").all(new Date(dayKey(since) + "T00:00:00").getTime()) as { created_at: number }[];
  const perDay = new Map<string, number>();
  for (const r of rows) perDay.set(dayKey(r.created_at), (perDay.get(dayKey(r.created_at)) ?? 0) + 1);
  const days = Array.from({ length: 28 }, (_, i) => {
    const k = dayKey(since + i * 86400000);
    const n = perDay.get(k) ?? 0;
    return { k, n, l: n === 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : 3 };
  });
  const isNew = stats.solvedQuestions === 0;

  const current = resume ?? next;
  const solvedHere = current ? [...questionRows(current.id).values()].filter((r) => r.correct).length : 0;

  return (
    <div className="stack" style={{ gap: 48 }}>
      <div className="split">
        {current ? (
          <section className="resume">
            <p className="muted">{isNew ? "Start here" : "Pick up where you left off"}{settings.displayName ? `, ${settings.displayName}` : ""}</p>
            <h1>{current.title}</h1>
            <p style={{ maxWidth: "58ch", fontSize: 18 }}>{current.summary}</p>
            <div className="row wrap" style={{ gap: "6px 20px" }}>
              <TypeBadge t={current.type} /><DifficultyBadge d={current.difficulty} />
              <span className="badge">{current.minutes} min</span>
              <span className="badge">{solvedHere} of {current.questions.length} tasks solved</span>
            </div>
            <Link className="btn btn-primary" style={{ minHeight: 48, paddingInline: 24, fontSize: 16 }} href={`/quests/${current.id}/play`} data-testid="continue-learning">
              {resume ? "Continue this quest" : "Start this quest"}
            </Link>
            {next && next.id !== current.id && <p className="small muted">Next up: <Link className="link" href={`/quests/${next.id}`}>{next.title}</Link></p>}
          </section>
        ) : (
          <section className="resume"><h1>You have finished every quest</h1><p className="muted">Open any port below to review its lesson and your answers.</p></section>
        )}
        <dl className="facts side" aria-label="Your figures">
          <div><dt>Experience</dt><dd data-testid="xp-total">{stats.xp.toLocaleString("en-US")} XP</dd></div>
          <div><dt>To level {stats.level.level + 1}</dt><dd>{(stats.level.next - stats.xp).toLocaleString("en-US")} XP</dd></div>
          <div><dt>Streak, best {stats.streak.best}</dt><dd>{stats.streak.current} day{stats.streak.current === 1 ? "" : "s"}</dd></div>
          <div><dt>Time spent learning</dt><dd>{formatDuration(stats.timeSec)}</dd></div>
        </dl>
      </div>

      <section className="panel" aria-labelledby="panel-h">
        <div className="panel-head">
          <h2 id="panel-h"><span data-testid="completed-count">{stats.completedQuests}</span> of {stats.totalQuests} quests finished</h2>
          <PortKey />
        </div>
        <div className="panel-cols">
          {categories.map((cat) => {
            const paths = lib.paths.filter((p) => p.category === cat);
            const quests = paths.flatMap((p) => p.quests);
            return (
              <div key={cat} className="panel-group">
                <h3><span>{cat}</span><span>{quests.filter((q) => statuses.get(q.id) === "completed").length}/{quests.length}</span></h3>
                {paths.map((p) => (
                  <div key={p.id} className="panel-row"><Link href={`/paths/${p.id}`}>{p.title}</Link><Ports quests={p.quests} statuses={statuses} link /></div>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      <div className="split">
        <section>
          <div className="sec-head"><h2>Recent activity</h2><Link className="small link" href="/progress">Full history</Link></div>
          {activity.length === 0 ? (
            <p className="muted" style={{ paddingTop: 14 }}>Your answers and finished quests will be listed here.</p>
          ) : (
            <ul className="list">
              {activity.map((a) => (
                <li key={a.id} className="list-item">
                  <span className="grow">
                    {ACTIVITY_LABEL[a.kind] ?? a.kind}{" "}
                    {a.kind === "achievement" ? <strong>{ACHIEVEMENTS.find((x) => x.id === a.detail)?.title ?? a.detail}</strong> : a.quest_id ? <Link className="link" href={`/quests/${a.quest_id}`}>{a.questTitle}</Link> : null}
                  </span>
                  <span className="faint tiny">{timeAgo(a.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="stack" style={{ gap: 36 }}>
          <section>
            <div className="sec-head"><h2>Today&apos;s challenge</h2><span className="badge">+50 XP</span></div>
            {daily ? (
              <div className="stack gap-1" style={{ paddingTop: 12 }}>
                <Link className="link" href={`/quests/${daily.id}`}>{daily.title}</Link>
                <p className="small muted">{statuses.get(daily.id) === "completed" ? "Done. There is a new one tomorrow." : `Finish it before midnight for the bonus. About ${daily.minutes} minutes.`}</p>
              </div>
            ) : <p className="muted small" style={{ paddingTop: 12 }}>Every available quest is done.</p>}
          </section>
          <section>
            <div className="sec-head"><h2>Last four weeks</h2></div>
            <div className="heat" role="img" style={{ paddingTop: 14 }} aria-label={`${days.reduce((n, d) => n + d.n, 0)} correct answers in the last four weeks`}>
              {days.map((d) => <span key={d.k} data-l={d.l} title={`${d.k}: ${d.n} correct answers`} />)}
            </div>
          </section>
          <section>
            <div className="sec-head"><h2>Achievements</h2><Link className="small link" href="/progress">{unlocked.size} of {ACHIEVEMENTS.length}</Link></div>
            <ul className="achievements">
              {[...recentAch, ...nextAch].map((a) => (
                <li key={a.id} className="achievement"><StatusDot s={unlocked.has(a.id) ? "completed" : "available"} /><div><div>{a.title}</div><div className="small muted">{a.description}</div></div></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
