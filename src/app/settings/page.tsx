// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { getSettings } from "@/lib/progress";
import { dataDir } from "@/lib/db";
import { SettingsForm } from "./SettingsForm";
import { DataPanel } from "./DataPanel";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  const settings = getSettings();
  return (
    <div className="stack gap-6" style={{ maxWidth: 820 }}>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Preferences are stored locally in the SQLite database at <code className="mono small">{dataDir()}</code>.</p>
        </div>
      </div>
      {/* A new key remounts the form, so a restored backup shows up in it. */}
      <SettingsForm key={JSON.stringify(settings)} initial={settings} />
      <DataPanel />
      <p className="small muted">
        CyberForge by Denizprof. Free software under the GNU AGPL v3, without warranty.{" "}
        <a href="https://github.com/Denizprof/cyberforge">Source code</a>
      </p>
    </div>
  );
}
