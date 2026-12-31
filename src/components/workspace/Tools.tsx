// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useMemo, useRef, useState } from "react";
import { FileText, Play } from "lucide-react";
import { api, useToast } from "../Toaster";

export function CodeView({ content, filter }: { content: string; filter?: string }) {
  const lines = content.replace(/\n$/, "").split("\n");
  const f = filter?.toLowerCase() ?? "";
  return (
    <div className="code-view">
      <table>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className={f && l.toLowerCase().includes(f) ? "hit" : undefined}>
              <td className="ln">{i + 1}</td>
              <td>{l}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Read-only explorer over the lab's virtual filesystem. Permissions are enforced by the server. */
export function FileExplorer({ questId, files }: { questId: string; files: string[] }) {
  const [current, setCurrent] = useState<string | null>(null);
  const [content, setContent] = useState<{ text: string; ok: boolean } | null>(null);
  const visible = files.filter((f) => !f.startsWith("/proc"));
  async function open(path: string) {
    setCurrent(path);
    try {
      const r = await api<{ content: string; ok: boolean }>("/api/lab", { action: "read", questId, path });
      setContent({ text: r.content, ok: r.ok });
    } catch (e) {
      setContent({ text: (e as Error).message, ok: false });
    }
  }
  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(160px, 240px) 1fr", gap: 12 }}>
      <nav className="file-tree card" style={{ padding: 6, maxHeight: 420, overflowY: "auto" }} aria-label="Lab files">
        {visible.map((f) => (
          <button key={f} aria-current={current === f} onClick={() => open(f)} title={f}>{f}</button>
        ))}
      </nav>
      <div style={{ minWidth: 0 }}>
        {current && content ? (
          <div className="stack gap-2">
            <div className="row gap-2 small mono muted"><FileText size={14} aria-hidden /> {current}</div>
            {content.ok ? <CodeView content={content.text || "(empty file)"} /> : <div className="alert alert-error">{content.text}</div>}
          </div>
        ) : (
          <div className="empty small">Select a file to view it. Files you cannot read (permissions) show an error, just like <code>cat</code> would.</div>
        )}
      </div>
    </div>
  );
}

export function EvidenceViewer({ artifacts }: { artifacts: { name: string; kind: string; content: string }[] }) {
  const [i, setI] = useState(0);
  const [filter, setFilter] = useState("");
  const a = artifacts[i];
  const matches = useMemo(() => (filter ? a.content.split("\n").filter((l) => l.toLowerCase().includes(filter.toLowerCase())).length : 0), [a, filter]);
  return (
    <div className="stack gap-2">
      {artifacts.length > 1 && (
        <div className="row gap-1 wrap" role="tablist" aria-label="Evidence files">
          {artifacts.map((x, j) => (
            <button key={x.name} role="tab" aria-selected={i === j} className="chip" onClick={() => setI(j)}>{x.name}</button>
          ))}
        </div>
      )}
      <div className="row gap-2">
        <span className="badge">{a.kind}</span>
        <span className="mono small muted grow">{a.name}</span>
        <label htmlFor="ev-filter" className="sr-only">Highlight lines containing</label>
        <input id="ev-filter" className="input input-mono" style={{ maxWidth: 220, height: 28 }} placeholder="highlight…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {filter && <span className="tiny faint">{matches} line(s)</span>}
      </div>
      <CodeView content={a.content} filter={filter} />
    </div>
  );
}

const KIND_COLOR: Record<string, string> = {
  internet: "var(--text-3)", router: "var(--cyan)", firewall: "var(--amber)", switch: "var(--cyan)", server: "var(--purple)", host: "var(--accent)", attacker: "var(--red)",
};

export function Topology({ topo }: { topo: { nodes: { id: string; label: string; kind: string; ip?: string }[]; links: [string, string][] } }) {
  const W = 640;
  const H = 260;
  const n = topo.nodes.length;
  const pos = new Map(topo.nodes.map((node, i) => {
    const cols = Math.min(n, 4);
    const row = Math.floor(i / cols);
    const rows = Math.ceil(n / cols);
    const inRow = Math.min(cols, n - row * cols);
    const col = i % cols;
    return [node.id, { x: ((col + 1) * W) / (inRow + 1), y: ((row + 1) * H) / (rows + 1) }];
  }));
  return (
    <svg className="topology" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Network diagram: ${topo.nodes.map((x) => `${x.label}${x.ip ? ` (${x.ip})` : ""}`).join(", ")}`}>
      {topo.links.map(([a, b], i) => {
        const p = pos.get(a);
        const q = pos.get(b);
        if (!p || !q) return null;
        return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="var(--border-strong)" strokeWidth={2} />;
      })}
      {topo.nodes.map((node) => {
        const p = pos.get(node.id)!;
        return (
          <g key={node.id} transform={`translate(${p.x},${p.y})`}>
            <rect x={-58} y={-22} width={116} height={44} rx={6} fill="var(--surface)" stroke={KIND_COLOR[node.kind] ?? "var(--border-strong)"} strokeWidth={1.5} />
            <text textAnchor="middle" y={-4} fontSize={12} fontWeight={600} fill="var(--text)">{node.label}</text>
            <text textAnchor="middle" y={12} fontSize={10.5} fill="var(--text-3)" fontFamily="var(--font-mono)">{node.ip ?? node.kind}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function CodeEditor({ starter, dockerEnabled }: { starter: string; dockerEnabled: boolean }) {
  const toast = useToast();
  const [code, setCode] = useState(starter);
  const [out, setOut] = useState<{ stdout: string; stderr: string; exitCode: number | null; timedOut: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const leaving = useRef(false); // Escape lets the next Tab leave the editor
  return (
    <div className="stack gap-2">
      <label htmlFor="code-editor" className="sr-only">Code editor</label>
      <textarea
        id="code-editor"
        className="code-editor"
        value={code}
        spellCheck={false}
        aria-describedby="code-keys"
        onFocus={() => { leaving.current = false; }}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            leaving.current = true;
            return;
          }
          if (e.key !== "Tab") leaving.current = false;
          if (e.key === "Tab" && !e.shiftKey && !leaving.current) {
            e.preventDefault();
            const t = e.currentTarget;
            const s = t.selectionStart;
            const next = code.slice(0, s) + "    " + code.slice(t.selectionEnd);
            setCode(next);
            requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4));
          }
        }}
      />
      <p id="code-keys" className="tiny faint">Tab indents. Press Esc, then Tab, to leave the editor.</p>
      <div className="row gap-2 wrap">
        <button
          className="btn btn-sm btn-primary"
          disabled={!dockerEnabled || busy}
          onClick={async () => {
            setBusy(true);
            try {
              setOut(await api("/api/sandbox", { code }));
            } catch (e) {
              toast((e as Error).message, "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Play size={13} aria-hidden /> {busy ? "Running…" : "Run in Docker sandbox"}
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => { setCode(starter); setOut(null); }}>Reset code</button>
        <span className="tiny faint">
          {dockerEnabled
            ? "Runs in a network-less, read-only container with CPU, memory and 8 s time limits."
            : "Running code is optional: enable the Docker sandbox in Settings. Every task here can be solved by reading the code."}
        </span>
      </div>
      {out && (
        <div className="code-view" style={{ padding: 10, whiteSpace: "pre-wrap" }}>
          {out.timedOut && <div style={{ color: "#f5b84b" }}>[timed out after 8 s]</div>}
          {out.stdout}
          {out.stderr && <div style={{ color: "#f28b8b" }}>{out.stderr}</div>}
          <div style={{ color: "#8a9298" }}>[exit code {String(out.exitCode)}]</div>
        </div>
      )}
    </div>
  );
}
