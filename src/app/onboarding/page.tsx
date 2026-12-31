// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { getLibrary } from "@/lib/content/loader";
import { getSettings, statusMap } from "@/lib/progress";
import { Ports } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { OnboardingForm } from "./OnboardingForm";

export const metadata = { title: "Welcome" };

export default function Onboarding() {
  const lib = getLibrary();
  const s = getSettings();
  const starters = lib.paths
    .map((p) => p.quests[0])
    .filter((q) => q.difficulty === "beginner" && q.prerequisites.length === 0)
    .slice(0, 6)
    .map((q) => ({ id: q.id, title: q.title }));
  const firstQuest = lib.paths[0]?.quests[0]?.id ?? lib.quests[0]?.id ?? "";
  const statuses = statusMap(lib);
  return (
    <div className="split welcome">
      <div className="stack gap-6">
        <div>
          <h1 style={{ fontSize: 44 }}>Learn security by doing it</h1>
          <p style={{ marginTop: 14, fontSize: 18, maxWidth: "56ch" }}>
            {BRAND.name} teaches in short quests: read a lesson, follow an example, then solve tasks on a simulated machine. It all runs on this computer, and nothing is sent anywhere.
          </p>
        </div>
        <OnboardingForm initialName={s.displayName} firstQuest={firstQuest} starters={starters} />
      </div>
      <aside className="panel" aria-label="What is included">
        <div className="panel-head"><h2>{lib.quests.length} quests in {lib.paths.length} paths</h2></div>
        {lib.paths.map((p) => <div key={p.id} className="panel-row" style={{ minHeight: 30 }}><span className="tiny">{p.title}</span><Ports quests={p.quests} statuses={statuses} /></div>)}
      </aside>
    </div>
  );
}
