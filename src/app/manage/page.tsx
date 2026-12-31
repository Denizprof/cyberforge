// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { contentDir, contentStats, getLibrary } from "@/lib/content/loader";
import { dataDir } from "@/lib/db";
import { listReports } from "@/lib/progress";
import { commandNames } from "@/lib/lab/shell";
import { SandboxStatus, ReportList } from "./ManageClient";

export const metadata = { title: "Content & Labs" };

export default function Manage() {
  const lib = getLibrary();
  const s = contentStats(lib);
  const reports = listReports().map((r) => ({ ...r, questTitle: r.quest_id ? lib.questById.get(r.quest_id)?.title ?? r.quest_id : null }));
  return (
    <div className="stack gap-6">
      <div className="page-head">
        <div>
          <h1>Content &amp; labs</h1>
          <p>Inspect the curriculum loaded from disk, lab environments, the optional Docker sandbox and content error reports.</p>
        </div>
      </div>

      <section className="card">
        <div className="card-head"><h2>Content library</h2><code className="mono small faint">{contentDir()}</code></div>
        <div className="card-pad stack gap-3">
          {lib.errors.length === 0 ? (
            <div className="alert alert-success"><CheckCircle2 size={16} aria-hidden /> All content files passed schema and cross-reference validation.</div>
          ) : (
            <div className="alert alert-error"><AlertTriangle size={16} aria-hidden /><div><strong>{lib.errors.length} validation error(s)</strong><ul className="small" style={{ margin: "6px 0 0", paddingLeft: 18 }}>{lib.errors.slice(0, 30).map((e) => <li key={e} className="mono">{e}</li>)}</ul></div></div>
          )}
          <dl className="facts">
            {[
              ["Learning paths", s.paths], ["Quests", s.quests], ["Questions & task checks", s.questions], ["Hints", s.hints],
              ["Lab quests (simulated)", s.labQuests], ["Lab environments", s.labEnvironments], ["CTF challenges", s.ctf], ["Investigations", s.investigations],
              ["Terminal command tasks", s.commandTasks], ["Glossary terms", s.glossary],
            ].map(([k, v]) => (
              <div key={k as string}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <p className="small muted">Content is read from YAML files at runtime and reloaded automatically when a file changes. Run <code className="mono">npm run validate-content</code> after editing. See <code className="mono">docs/CONTENT_AUTHORING.md</code>.</p>
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h2>Lab environments</h2><span className="badge">Simulated</span></div>
        <div className="card-pad stack gap-3">
          <p className="small muted">
            Lab terminals are powered by forge-sh, a simulated shell implemented in TypeScript. Commands are interpreted against an in-memory virtual filesystem and mock network.
            They never execute on your computer, never read your files and never reach the internet. Each quest keeps its own lab state, which you can reset.
          </p>
          <div className="table-scroll"><table className="table">
            <thead><tr><th>Environment</th><th>Host</th><th>Files</th><th>Mock hosts</th><th>Used by</th></tr></thead>
            <tbody>
              {[...lib.labs.values()].map((l) => (
                <tr key={l.id}>
                  <td><strong>{l.title}</strong><div className="tiny faint">{l.description}</div></td>
                  <td className="mono small">{l.user}@{l.hostname}</td>
                  <td>{Object.keys(l.files).length}</td>
                  <td>{Object.keys(l.network.hosts).length}</td>
                  <td>{lib.quests.filter((q) => q.lab === l.id).length} quests</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="small"><span className="faint">Supported commands: </span><span className="mono">{commandNames().join(" ")}</span></div>
        </div>
      </section>

      <SandboxStatus />

      <section className="card">
        <div className="card-head"><h2>Content error reports</h2><span className="small muted">{reports.length}</span></div>
        <ReportList reports={reports} />
      </section>

      <section className="card card-pad small muted">
        Progress database: <code className="mono">{dataDir()}/cyberforge.db</code>
      </section>
    </div>
  );
}
