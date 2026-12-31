// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { handle, readJson, str } from "@/lib/api";
import { addTime, openQuest, ProgressError, questProgressView, revealSolution, submitAnswer, takeHint, toggleBookmark } from "@/lib/progress";

/**
 * All quest interactions. Grading happens here, on the trusted server side:
 * answer keys never leave the server until a question is solved or revealed.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await readJson(req);
    const questId = str(b.questId, "questId");
    switch (b.action) {
      case "open":
        openQuest(questId);
        return questProgressView(questId);
      case "state":
        return questProgressView(questId);
      case "time":
        addTime(questId, Number(b.seconds) || 0);
        return { ok: true };
      case "answer":
        return submitAnswer(questId, str(b.questionId, "questionId"), b.answer);
      case "hint":
        return takeHint(questId, str(b.questionId, "questionId"), Number(b.index));
      case "reveal":
        return revealSolution(questId, str(b.questionId, "questionId"));
      case "bookmark":
        return { bookmarked: toggleBookmark(questId) };
      default:
        throw new ProgressError("unknown action", 400);
    }
  });
}
