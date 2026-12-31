// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { z } from "zod";
import { handle, readJson } from "@/lib/api";
import { getSettings, ProgressError, saveSettings } from "@/lib/progress";

const SettingsPatch = z
  .object({
    onboarded: z.boolean(),
    displayName: z.string().trim().max(40),
    theme: z.enum(["dark", "light", "system"]),
    experience: z.enum(["new", "some", "experienced"]),
    dailyGoalMinutes: z.number().int().min(5).max(240),
    ignorePrerequisites: z.boolean(),
    reducedMotion: z.boolean(),
    terminalFontSize: z.number().int().min(11).max(22),
    dockerSandbox: z.boolean(),
  })
  .partial()
  .strict();

export async function GET() {
  return handle(() => getSettings());
}

export async function POST(req: Request) {
  return handle(async () => {
    const parsed = SettingsPatch.safeParse(await readJson(req));
    if (!parsed.success) throw new ProgressError("invalid settings: " + parsed.error.issues[0]?.message, 400);
    return saveSettings(parsed.data);
  });
}
