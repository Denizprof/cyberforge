// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { Modal } from "@/components/Modal";
import { api, useToast } from "@/components/Toaster";

export function DataPanel() {
  const toast = useToast();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [includeSettings, setIncludeSettings] = useState(false);
  const [restore, setRestore] = useState<{ name: string; data: unknown } | null>(null);

  async function pick(f: File | undefined) {
    if (!f) return;
    if (f.size > 2_000_000) return toast("Backup file is too large (max 2 MB).", "error");
    try {
      setRestore({ name: f.name, data: JSON.parse(await f.text()) });
    } catch {
      toast("That file is not valid JSON.", "error");
    }
  }

  return (
    <section className="card">
      <div className="card-head"><h2>Your data</h2></div>
      <div className="card-pad stack gap-4">
        <div className="row between gap-3 wrap">
          <div><strong>Back up progress</strong><p className="small muted">Downloads a JSON file with progress, XP, achievements, bookmarks, labs and settings.</p></div>
          <a className="btn" href="/api/data" download data-testid="backup-download"><Download size={15} aria-hidden /> Download backup</a>
        </div>
        <div className="divider" style={{ margin: 0 }} />
        <div className="row between gap-3 wrap">
          <div><strong>Restore from backup</strong><p className="small muted">Replaces all current progress with the contents of a backup file.</p></div>
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" id="restore-file" onChange={(e) => pick(e.target.files?.[0])} />
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={15} aria-hidden /> Choose backup file</button>
        </div>
        {restore && (
          <div className="alert alert-warn" role="alert">
            <div className="stack gap-2">
              <span>Restore <strong>{restore.name}</strong>? Your current progress will be replaced.</span>
              <div className="row gap-2">
                <button
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    try {
                      const r = await api<{ rows: number }>("/api/data", { action: "import", backup: restore.data });
                      toast(`Restored ${r.rows} records.`, "success");
                      setRestore(null);
                      router.refresh();
                    } catch (e) {
                      toast((e as Error).message, "error");
                    }
                  }}
                >
                  Restore now
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setRestore(null)}>Cancel</button>
              </div>
            </div>
          </div>
        )}
        <div className="divider" style={{ margin: 0 }} />
        <div className="row between gap-3 wrap">
          <div><strong>Reset progress</strong><p className="small muted">Permanently deletes local progress. Download a backup first if you may want it back.</p></div>
          <button className="btn btn-danger" onClick={() => setConfirmOpen(true)}><Trash2 size={15} aria-hidden /> Reset progress…</button>
        </div>
      </div>
      {confirmOpen && (
        <Modal labelledBy="reset-title" onClose={() => setConfirmOpen(false)}>
            <h2 id="reset-title">Reset all progress?</h2>
            <p className="small muted" style={{ margin: "8px 0 12px" }}>This deletes XP, completed quests, achievements, bookmarks, lab state and history. This cannot be undone. Type <strong className="mono">RESET</strong> to confirm.</p>
            <label htmlFor="reset-phrase" className="sr-only">Confirmation phrase</label>
            <input id="reset-phrase" className="input input-mono" value={phrase} autoFocus onChange={(e) => setPhrase(e.target.value)} />
            <label className="row gap-2 small" style={{ marginTop: 10 }}>
              <input type="checkbox" checked={includeSettings} onChange={(e) => setIncludeSettings(e.target.checked)} /> Also reset settings and show onboarding again
            </label>
            <div className="row gap-2" style={{ justifyContent: "flex-end", marginTop: 14 }}>
              <button className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>Cancel</button>
              <button
                className="btn btn-danger"
                disabled={phrase !== "RESET"}
                onClick={async () => {
                  try {
                    await api("/api/data", { action: "reset", confirm: phrase, includeSettings });
                    setConfirmOpen(false);
                    setPhrase("");
                    toast("Progress reset.", "success");
                    router.push("/");
                    router.refresh();
                  } catch (e) {
                    toast((e as Error).message, "error");
                  }
                }}
              >
                Delete my progress
              </button>
            </div>
        </Modal>
      )}
    </section>
  );
}
