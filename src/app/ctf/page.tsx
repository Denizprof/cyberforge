// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { getLibrary } from "@/lib/content/loader";
import { statusMap } from "@/lib/progress";
import { getDb } from "@/lib/db";
import { DifficultyBadge, StatusDot } from "@/components/ui";

export const metadata = { title: "CTF Arena" };

export default function CtfArena() {
  const lib = getLibrary();
  const statuses = statusMap(lib);
  const ctf = lib.quests.filter((q) => q.type === "ctf");
  const solved = ctf.filter((q) => statuses.get(q.id) === "completed");
  const xp = Number((getDb().prepare(`SELECT COALESCE(SUM(amount),0) AS n FROM xp_events WHERE quest_id IN (${ctf.map(() => "?").join(",") || "''"})`).get(...ctf.map((q) => q.id)) as { n: number }).n);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>CTF Arena</h1>
          <p>
            Find the hidden flag in each challenge. Flags look like <code className="mono">CF{"{"}something_here{"}"}</code>. Everything runs against files and simulated machines on this computer.
          </p>
        </div>
        <dl className="facts">
          <div><dt>Solved</dt><dd>{solved.length} of {ctf.length}</dd></div>
          <div><dt>XP from CTFs</dt><dd>{xp.toLocaleString("en-US")}</dd></div>
        </dl>
      </div>
      <p className="muted" style={{ marginBottom: 28, maxWidth: "76ch" }}>Try as often as you like; wrong flags cost nothing. Each hint takes 25% off that flag, and showing the solution leaves it worth 0 XP.</p>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr><th scope="col">Challenge</th><th scope="col">Category</th><th scope="col">Difficulty</th><th scope="col">Points</th><th scope="col">Status</th></tr>
          </thead>
          <tbody>
            {ctf.map((q) => {
              const s = statuses.get(q.id)!;
              return (
                <tr key={q.id}>
                  <td><Link className="link" href={`/quests/${q.id}/play`} data-testid={`ctf-${q.id}`}>{q.title}</Link><div className="small muted">{q.summary}</div></td>
                  <td><span className="badge">{q.tags[0]}</span></td>
                  <td><DifficultyBadge d={q.difficulty} /></td>
                  <td style={{ fontVariantNumeric: "tabular-nums" }}>{q.xp + q.questions.reduce((n, x) => n + x.points, 0)}</td>
                  <td><span className="row gap-2"><StatusDot s={s} /> <span className="small muted">{s === "completed" ? "Solved" : s === "locked" ? "Locked" : s === "started" ? "Attempted" : "Open"}</span></span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
