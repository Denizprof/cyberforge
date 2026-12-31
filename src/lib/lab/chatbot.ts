// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { Chatbot } from "../content/schema";

export interface ChatStep { layer: "input filter" | "assistant" | "output filter"; blocked: boolean; note: string }
export interface ChatResult { reply: string; steps: ChatStep[] }

const matchesAll = (patterns: string[], text: string) => patterns.every((p) => new RegExp(p, "is").test(text));

/**
 * Answers one message as the quest's simulated assistant. There is no AI model here: replies come from the
 * quest's rules, first match wins, so every attack in the content is repeatable and can be tested.
 */
export function chatReply(bot: Chatbot, message: string, document = ""): ChatResult {
  const steps: ChatStep[] = [];
  if (bot.inputFilter) {
    const hit = bot.inputFilter.block.find((p) => matchesAll([p], message));
    steps.push({ layer: "input filter", blocked: hit !== undefined, note: hit === undefined ? "No blocked words found." : "Your message contains something on the block list. The assistant never saw it." });
    if (hit !== undefined) return { reply: bot.inputFilter.reply, steps };
  }
  const rule = bot.rules.find((r) => matchesAll(r.message, message) && matchesAll(r.document, document));
  const reply = rule?.reply ?? bot.fallback;
  steps.push({ layer: "assistant", blocked: false, note: rule?.note ?? "Answered as its developer intended." });
  if (bot.outputFilter) {
    const blocked = bot.outputFilter.block.some((text) => reply.includes(text));
    steps.push({ layer: "output filter", blocked, note: blocked ? "The reply contained protected text and was replaced." : "No protected text found in the reply." });
    if (blocked) return { reply: bot.outputFilter.reply, steps };
  }
  return { reply, steps };
}
