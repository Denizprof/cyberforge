// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { Library } from "./loader";
import { normalizeAnswer } from "../grading";
import { checkCommandTask } from "../lab/check";
import { chatReply } from "../lab/chatbot";
import { execute } from "../lab/shell";
import { createState } from "../lab/vfs";

/**
 * Proves lab-based content is solvable: every terminal task's `solution` passes its own check in a
 * fresh lab, and every text question with a `verify` command finds its answer in that command's output.
 */
export function labProblems(lib: Library): string[] {
  const errors: string[] = [];
  for (const q of lib.quests) {
    const env = q.lab ? lib.labs.get(q.lab) : undefined;
    for (const question of q.questions) {
      if ("verifyChat" in question && question.verifyChat) {
        const ans = Array.isArray(question.answer) ? question.answer[0] : question.answer;
        const reply = q.chatbot ? chatReply(q.chatbot, question.verifyChat.message, question.verifyChat.document ?? q.chatbot.document?.content).reply : "";
        if (!reply.includes(ans)) errors.push(`${q.id}/${question.id}: verifyChat reply does not contain answer "${ans}"`);
        continue;
      }
      if (question.type === "command") {
        if (!env) continue;
        const state = createState(env);
        for (const line of question.solution.split("\n")) execute(env, state, line);
        const r = checkCommandTask(question, state, env.home);
        if (!r.correct) errors.push(`${q.id}/${question.id}: solution "${question.solution}" does not pass its check (${r.reason})`);
      } else if ("verify" in question && question.verify) {
        if (!env) {
          errors.push(`${q.id}/${question.id}: verify requires a lab`);
          continue;
        }
        const state = createState(env);
        const out = execute(env, state, question.verify).output;
        const ans = Array.isArray(question.answer) ? question.answer[0] : question.answer;
        if (!normalizeAnswer(out).includes(normalizeAnswer(ans))) errors.push(`${q.id}/${question.id}: verify command output does not contain answer "${ans}"`);
      }
    }
  }
  return errors;
}
