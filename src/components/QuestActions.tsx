// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bookmark, BookmarkCheck, MessageSquareWarning } from "lucide-react";
import { Modal } from "./Modal";
import { api, useToast } from "./Toaster";

export function BookmarkButton({ questId, initial, small }: { questId: string; initial: boolean; small?: boolean }) {
  const [on, setOn] = useState(initial);
  const toast = useToast();
  const router = useRouter();
  return (
    <button
      type="button"
      className={`btn${small ? " btn-sm" : ""}`}
      aria-pressed={on}
      data-testid="bookmark"
      onClick={async () => {
        try {
          const r = await api<{ bookmarked: boolean }>("/api/quest", { action: "bookmark", questId });
          setOn(r.bookmarked);
          toast(r.bookmarked ? "Bookmarked" : "Bookmark removed", "success");
          router.refresh();
        } catch (e) {
          toast((e as Error).message, "error");
        }
      }}
    >
      {on ? <BookmarkCheck size={15} aria-hidden /> : <Bookmark size={15} aria-hidden />} {on ? "Bookmarked" : "Bookmark"}
    </button>
  );
}

export function ReportButton({ questId, small }: { questId?: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const toast = useToast();
  return (
    <>
      <button type="button" className={`btn btn-ghost${small ? " btn-sm" : ""}`} onClick={() => setOpen(true)}>
        <MessageSquareWarning size={15} aria-hidden /> Report a content error
      </button>
      {open && (
        <Modal labelledBy="report-title" onClose={() => setOpen(false)}>
            <h2 id="report-title">Report a content error</h2>
            <p className="small muted" style={{ margin: "6px 0 12px" }}>Reports are saved locally and listed under Content &amp; Labs, so you or a content author can fix the YAML file.</p>
            <label htmlFor="report-msg" className="label">What is wrong?</label>
            <textarea id="report-msg" className="textarea" autoFocus maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} />
            {err && <div className="alert alert-error" role="alert" style={{ marginTop: 8 }}>{err}</div>}
            <div className="row gap-2" style={{ justifyContent: "flex-end", marginTop: 12 }}>
              <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  try {
                    await api("/api/data", { action: "report", questId, message: msg });
                    setOpen(false);
                    setMsg("");
                    setErr(null);
                    toast("Thanks, report saved locally.", "success");
                  } catch (e) {
                    setErr((e as Error).message);
                  }
                }}
              >
                Save report
              </button>
            </div>
        </Modal>
      )}
    </>
  );
}
