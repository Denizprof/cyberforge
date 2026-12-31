// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useToast } from "@/components/Toaster";
import type { Settings } from "@/lib/progress";

export function SettingsForm({ initial }: { initial: Settings }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { displayName, theme, dailyGoalMinutes, ignorePrerequisites, reducedMotion, terminalFontSize, dockerSandbox, experience } = s;
      setS(await api<Settings>("/api/settings", { displayName, theme, dailyGoalMinutes, ignorePrerequisites, reducedMotion, terminalFontSize, dockerSandbox, experience }));
      toast("Settings saved", "success");
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <div className="card-head"><h2>Preferences</h2></div>
      <div className="card-pad stack gap-4">
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor="s-name">Display name</label>
            <input id="s-name" className="input" maxLength={40} value={s.displayName} onChange={(e) => set("displayName", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="s-theme">Theme</label>
            <select id="s-theme" className="select" value={s.theme} onChange={(e) => set("theme", e.target.value as Settings["theme"])}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">Match system</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="s-goal">Daily goal (minutes)</label>
            <input id="s-goal" type="number" min={5} max={240} className="input" value={s.dailyGoalMinutes} onChange={(e) => set("dailyGoalMinutes", Number(e.target.value))} />
          </div>
          <div className="field">
            <label htmlFor="s-term">Terminal font size (px)</label>
            <input id="s-term" type="number" min={11} max={22} className="input" value={s.terminalFontSize} onChange={(e) => set("terminalFontSize", Number(e.target.value))} />
          </div>
        </div>
        <label className="option" data-checked={s.ignorePrerequisites}>
          <input type="checkbox" checked={s.ignorePrerequisites} onChange={(e) => set("ignorePrerequisites", e.target.checked)} />
          <span><strong>Unlock all quests</strong><br /><span className="small muted">Ignore prerequisites. Useful if you already know the basics.</span></span>
        </label>
        <label className="option" data-checked={s.reducedMotion}>
          <input type="checkbox" checked={s.reducedMotion} onChange={(e) => set("reducedMotion", e.target.checked)} />
          <span><strong>Reduce motion</strong><br /><span className="small muted">Disable transitions and progress animations.</span></span>
        </label>
        <label className="option" data-checked={s.dockerSandbox}>
          <input type="checkbox" checked={s.dockerSandbox} onChange={(e) => set("dockerSandbox", e.target.checked)} />
          <span>
            <strong>Enable Docker sandbox for code exercises (optional, advanced)</strong><br />
            <span className="small muted">Lets coding quests run Python inside an isolated container (no network, read-only, resource limits). Requires Docker and the python:3.12-alpine image. See Content &amp; Labs for status.</span>
          </span>
        </label>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn btn-primary" disabled={busy}>Save settings</button>
        </div>
      </div>
    </form>
  );
}
