// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { handle, readJson } from "@/lib/api";
import { getSettings, ProgressError } from "@/lib/progress";
import { runPython, sandboxStatus } from "@/lib/sandbox";

let running = 0;

export async function GET() {
  return handle(() => sandboxStatus());
}

/** Runs Python in an isolated, network-less Docker container. Disabled unless enabled in Settings. */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await readJson(req);
    if (!getSettings().dockerSandbox) throw new ProgressError("The Docker sandbox is disabled. Enable it in Settings.", 403);
    if (typeof b.code !== "string") throw new ProgressError("code required", 400);
    if (running >= 2) throw new ProgressError("Sandbox busy, try again in a moment.", 429);
    const status = sandboxStatus();
    if (!status.image) throw new ProgressError(status.detail, 503);
    running++;
    try {
      return await runPython(b.code);
    } finally {
      running--;
    }
  });
}
