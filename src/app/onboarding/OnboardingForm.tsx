// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/Toaster";

export function OnboardingForm({ initialName, firstQuest, starters }: { initialName: string; firstQuest: string; starters: { id: string; title: string }[] }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [experience, setExperience] = useState<"new" | "some" | "experienced">("new");
  const [goal, setGoal] = useState(20);
  const [start, setStart] = useState(firstQuest);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/settings", { onboarded: true, displayName: name.trim(), experience, dailyGoalMinutes: goal, ignorePrerequisites: experience === "experienced" });
      router.push(`/quests/${start}/play`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="stack gap-6" onSubmit={submit}>
      <div className="field">
        <label htmlFor="ob-name">Your name (optional)</label>
        <input id="ob-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      </div>
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 6 }}>Your security experience</legend>
        <div className="row gap-2 wrap">
          {([
            ["new", "None yet"],
            ["some", "Some IT background"],
            ["experienced", "Experienced (unlock all quests)"],
          ] as const).map(([v, label]) => (
            <button type="button" key={v} className="chip" aria-pressed={experience === v} onClick={() => setExperience(v)}>{label}</button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="ob-goal">Daily goal</label>
          <select id="ob-goal" className="select" value={goal} onChange={(e) => setGoal(Number(e.target.value))}>
            {[10, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes / day</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ob-start">First quest</label>
          <select id="ob-start" className="select" value={start} onChange={(e) => setStart(e.target.value)}>
            {starters.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </div>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="row wrap gap-4" style={{ flexDirection: "row-reverse", justifyContent: "flex-end" }}>
        <span className="small faint">You can change this later in Settings.</span>
        <button className="btn btn-primary" disabled={busy} data-testid="onboarding-start">
          Start my first quest
        </button>
      </div>
    </form>
  );
}
