// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
/**
 * Validates the content library: schema, references, duplicates, lab solvability, and prints measured counts.
 * Usage: npm run validate-content   (exit code 1 on any error)
 */
import { contentDir, contentStats, loadLibraryFrom } from "../src/lib/content/loader";
import { labProblems } from "../src/lib/content/qa";

const lib = loadLibraryFrom(contentDir());
const problems = [...lib.errors, ...labProblems(lib)];
const s = contentStats(lib);

console.log("CyberForge content validation");
console.log("-----------------------------");
console.log(`learning paths        ${s.paths}`);
console.log(`quests                ${s.quests}`);
console.log(`questions/task checks ${s.questions}`);
console.log(`hints                 ${s.hints}`);
console.log(`lab quests            ${s.labQuests} (across ${s.labEnvironments} simulated environments)`);
console.log(`chatbot labs          ${s.chatbotLabs}`);
console.log(`terminal command tasks ${s.commandTasks}`);
console.log(`CTF challenges        ${s.ctf}`);
console.log(`investigations        ${s.investigations}`);
console.log(`glossary terms        ${s.glossary}`);

const quality: string[] = [];
for (const q of lib.quests) {
  // CTF briefs are intentionally short; the challenge is the exercise.
  if (q.type !== "ctf" && q.lesson.split(/\s+/).length < 40) quality.push(`${q.id}: lesson is shorter than 40 words`);
  if (!q.questions.some((x) => x.hints.length > 0)) quality.push(`${q.id}: no hints at all`);
}

if (quality.length) {
  console.log(`\n${quality.length} quality warning(s):`);
  for (const w of quality) console.log("  - " + w);
}
if (problems.length) {
  console.error(`\n${problems.length} error(s):`);
  for (const e of problems) console.error("  - " + e);
  process.exit(1);
}
console.log("\nAll content is valid.");
