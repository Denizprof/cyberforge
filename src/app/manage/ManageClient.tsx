// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Box, Trash2 } from "lucide-react";
import { api, useToast } from "@/components/Toaster";
import { timeAgo } from "@/components/ui";

export function SandboxStatus() {
  const [s, setS] = useState<{ docker: boolean; image: boolean; detail: string } | null>(null);
  const check = () => {
    setS(null);
    fetch("/api/sandbox").then((r) => r.json()).then(setS).catch(() => setS({ docker: false, image: false, detail: "Status check failed" }));
  };
  useEffect(check, []);
  return (
    <section className="card">
      <div className="card-head"><h2 className="row gap-2"><Box size={15} aria-hidden /> Optional Docker sandbox</h2><button className="btn btn-sm" onClick={check}>Re-check</button></div>
      <div className="card-pad stack gap-2 small">
        <p className="muted">
          Not required for any quest. When enabled in Settings, coding quests can run Python inside a container with no network, a read-only filesystem,
          a non-root user, all capabilities dropped, 128 MB memory, 0.5 CPU, 32 processes and an 8-second timeout. No host folders, environment variables
          or the Docker socket are shared with the container.
        </p>
        {s === null ? <span className="faint">Checking…</span> : (
          <div className={`alert ${s.image ? "alert-success" : s.docker ? "alert-warn" : "alert-info"}`}>
            {s.detail}
          </div>
        )}
      </div>
    </section>
  );
}

export function ReportList({ reports }: { reports: { id: number; quest_id: string | null; questTitle: string | null; message: string; created_at: number }[] }) {
  const router = useRouter();
  const toast = useToast();
  if (!reports.length) return <p className="card-pad small muted">No reports. Use “Report a content error” on any quest page to note a problem.</p>;
  return (
    <ul className="list">
      {reports.map((r) => (
        <li key={r.id} className="list-item" style={{ alignItems: "flex-start" }}>
          <div className="grow">
            <div className="small"><strong>{r.questTitle ?? "General"}</strong> <span className="faint" suppressHydrationWarning>· {timeAgo(r.created_at)}</span></div>
            <p className="small muted" style={{ whiteSpace: "pre-wrap" }}>{r.message}</p>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            aria-label="Delete report"
            onClick={async () => {
              if (!confirm("Delete this report?")) return;
              try {
                await api("/api/data", { action: "delete-report", id: r.id });
                router.refresh();
              } catch (e) {
                toast((e as Error).message, "error");
              }
            }}
          >
            <Trash2 size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}
