// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { Question } from "../content/schema";
import { normalizePath, type LabState } from "./vfs";

type CommandQ = Extract<Question, { type: "command" }>;

/**
 * Validates a command task against the lab session's recorded history and state.
 * A task passes when some executed command matches the pattern (and produced the
 * expected output), and any state requirements hold right now.
 */
export function checkCommandTask(q: CommandQ, state: LabState | null, home: string): { correct: boolean; reason?: string } {
  if (!state || state.history.length === 0) return { correct: false, reason: "Run commands in the lab terminal first, then check the task." };
  const re = new RegExp(q.check.command, "i");
  const hit = state.history.some((h) => re.test(h.cmd) && (!q.check.output || h.output.includes(q.check.output)));
  if (!hit) return { correct: false, reason: "None of the commands you ran so far completes this task yet." };
  if (q.check.cwd && state.cwd !== normalizePath(q.check.cwd, "/", home)) return { correct: false, reason: "You ran the right kind of command, but you are not in the expected directory now." };
  if (q.check.fileContains) {
    const n = state.fs[normalizePath(q.check.fileContains.path, "/", home)];
    if (!n || !(n.content ?? "").includes(q.check.fileContains.text)) return { correct: false, reason: "The expected file does not contain the expected content yet." };
  }
  if (q.check.fileMode) {
    const n = state.fs[normalizePath(q.check.fileMode.path, "/", home)];
    if (!n || n.mode !== q.check.fileMode.mode) return { correct: false, reason: "The file's permissions are not what the task asks for yet." };
  }
  return { correct: true };
}
