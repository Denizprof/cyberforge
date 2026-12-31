// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { handle, readJson, str } from "@/lib/api";
import { labChat, labExec, labInfo, labReadFile, labReset, ProgressError } from "@/lib/progress";

/** Simulated lab terminal. Nothing here runs on the host OS: commands are interpreted by forge-sh. */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await readJson(req);
    const questId = str(b.questId, "questId");
    switch (b.action) {
      case "info":
        return labInfo(questId);
      case "exec":
        return labExec(questId, b.command);
      case "chat":
        return labChat(questId, b.message, b.document);
      case "read":
        return labReadFile(questId, b.path);
      case "reset":
        labReset(questId);
        return labInfo(questId);
      default:
        throw new ProgressError("unknown action", 400);
    }
  });
}
