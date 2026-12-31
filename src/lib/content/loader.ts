// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { Glossary, LabEnv, LearningPath, type GlossaryEntry, type Quest } from "./schema";

export interface QuestWithPath extends Quest {
  pathId: string;
  pathTitle: string;
  index: number;
}

export interface Library {
  paths: LearningPath[];
  quests: QuestWithPath[];
  questById: Map<string, QuestWithPath>;
  labs: Map<string, LabEnv>;
  glossary: GlossaryEntry[];
  errors: string[];
  loadedAt: number;
}

export function contentDir(): string {
  return process.env.CYBERFORGE_CONTENT_DIR ?? path.join(process.cwd(), "content");
}

function listYaml(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))
    .sort()
    .map((f) => path.join(dir, f));
}

function fingerprint(root: string): string {
  const files = [...listYaml(path.join(root, "paths")), ...listYaml(path.join(root, "labs")), path.join(root, "glossary.yaml")];
  return files
    .filter((f) => fs.existsSync(f))
    .map((f) => `${f}:${fs.statSync(f).mtimeMs}`)
    .join("|");
}

function formatZod(file: string, err: { issues: { path: (string | number)[]; message: string }[] }): string[] {
  return err.issues.slice(0, 20).map((i) => `${path.basename(file)}: ${i.path.join(".")}: ${i.message}`);
}

/** Loads and validates the whole content library from disk. Does not throw on content errors. */
export function loadLibraryFrom(root: string): Library {
  const errors: string[] = [];
  const paths: LearningPath[] = [];
  for (const file of listYaml(path.join(root, "paths"))) {
    try {
      const raw = YAML.parse(fs.readFileSync(file, "utf8"));
      const parsed = LearningPath.safeParse(raw);
      if (parsed.success) paths.push(parsed.data);
      else errors.push(...formatZod(file, parsed.error));
    } catch (e) {
      errors.push(`${path.basename(file)}: YAML parse error: ${(e as Error).message}`);
    }
  }
  paths.sort((a, b) => a.order - b.order);

  const labs = new Map<string, LabEnv>();
  for (const file of listYaml(path.join(root, "labs"))) {
    try {
      const parsed = LabEnv.safeParse(YAML.parse(fs.readFileSync(file, "utf8")));
      if (parsed.success) {
        if (labs.has(parsed.data.id)) errors.push(`duplicate lab id ${parsed.data.id}`);
        labs.set(parsed.data.id, parsed.data);
      } else errors.push(...formatZod(file, parsed.error));
    } catch (e) {
      errors.push(`${path.basename(file)}: YAML parse error: ${(e as Error).message}`);
    }
  }

  let glossary: GlossaryEntry[] = [];
  const gFile = path.join(root, "glossary.yaml");
  if (fs.existsSync(gFile)) {
    const parsed = Glossary.safeParse(YAML.parse(fs.readFileSync(gFile, "utf8")));
    if (parsed.success) glossary = [...parsed.data].sort((a, b) => a.term.localeCompare(b.term));
    else errors.push(...formatZod(gFile, parsed.error));
  }

  const quests: QuestWithPath[] = [];
  const questById = new Map<string, QuestWithPath>();
  const pathIds = new Set<string>();
  for (const p of paths) {
    if (pathIds.has(p.id)) errors.push(`duplicate path id ${p.id}`);
    pathIds.add(p.id);
    p.quests.forEach((q, index) => {
      const qp: QuestWithPath = { ...q, pathId: p.id, pathTitle: p.title, index };
      if (questById.has(q.id)) errors.push(`duplicate quest id ${q.id}`);
      questById.set(q.id, qp);
      quests.push(qp);
    });
  }

  errors.push(...crossValidate(quests, questById, labs));
  return { paths, quests, questById, labs, glossary, errors, loadedAt: Date.now() };
}

/** Referential and semantic checks the schema cannot express. */
export function crossValidate(quests: QuestWithPath[], byId: Map<string, QuestWithPath>, labs: Map<string, LabEnv>): string[] {
  const errors: string[] = [];
  const prompts = new Map<string, string>();
  for (const q of quests) {
    const qids = new Set<string>();
    for (const pre of q.prerequisites) {
      if (!byId.has(pre)) errors.push(`${q.id}: unknown prerequisite ${pre}`);
      if (pre === q.id) errors.push(`${q.id}: quest lists itself as prerequisite`);
    }
    for (const r of q.related) if (!byId.has(r)) errors.push(`${q.id}: unknown related quest ${r}`);
    if (q.lab && !labs.has(q.lab)) errors.push(`${q.id}: unknown lab ${q.lab}`);
    if (q.chatbot) {
      for (const p of [...(q.chatbot.inputFilter?.block ?? []), ...q.chatbot.rules.flatMap((r) => [...r.message, ...r.document])]) {
        try {
          new RegExp(p, "is");
        } catch {
          errors.push(`${q.id}: invalid chatbot regex ${p}`);
        }
      }
    }
    for (const question of q.questions) {
      if (qids.has(question.id)) errors.push(`${q.id}: duplicate question id ${question.id}`);
      qids.add(question.id);
      const key = question.prompt.trim().toLowerCase();
      const prev = prompts.get(key);
      // Generic flag prompts ("Submit the flag.") are legitimately identical across CTF challenges.
      if (prev && question.type !== "flag") errors.push(`${q.id}/${question.id}: duplicate prompt (also in ${prev})`);
      prompts.set(key, `${q.id}/${question.id}`);
      if (question.type === "mcq" && question.answer >= question.options.length)
        errors.push(`${q.id}/${question.id}: answer index out of range`);
      if (question.type === "multi") {
        if (question.answer.some((a) => a >= question.options.length)) errors.push(`${q.id}/${question.id}: answer index out of range`);
        if (new Set(question.answer).size !== question.answer.length) errors.push(`${q.id}/${question.id}: duplicate answer indices`);
      }
      if ((question.type === "mcq" || question.type === "multi") && new Set(question.options).size !== question.options.length)
        errors.push(`${q.id}/${question.id}: duplicate options`);
      if (question.type === "command") {
        if (!q.lab) errors.push(`${q.id}/${question.id}: command question requires a lab`);
        try {
          new RegExp(question.check.command, "i");
        } catch {
          errors.push(`${q.id}/${question.id}: invalid command regex`);
        }
      }
      if ("match" in question && question.match === "regex") {
        const answers = Array.isArray(question.answer) ? question.answer : [question.answer];
        for (const a of answers) {
          try {
            new RegExp(a, "i");
          } catch {
            errors.push(`${q.id}/${question.id}: invalid answer regex ${a}`);
          }
        }
      }
      if (question.type === "flag") {
        const answers = Array.isArray(question.answer) ? question.answer : [question.answer];
        if (!answers.every((a) => /^CF\{[^}]+\}$/.test(a))) errors.push(`${q.id}/${question.id}: flags must use CF{...} format`);
      }
    }
  }
  // prerequisite cycles
  const state = new Map<string, number>();
  const visit = (qid: string, stack: string[]): void => {
    if (state.get(qid) === 2) return;
    if (state.get(qid) === 1) {
      errors.push(`prerequisite cycle: ${[...stack, qid].join(" -> ")}`);
      return;
    }
    state.set(qid, 1);
    for (const p of byId.get(qid)?.prerequisites ?? []) if (byId.has(p)) visit(p, [...stack, qid]);
    state.set(qid, 2);
  };
  for (const q of quests) visit(q.id, []);
  return errors;
}

let cache: { key: string; root: string; lib: Library } | null = null;

/** Cached library; reloads automatically when any content file changes on disk. */
export function getLibrary(): Library {
  const root = contentDir();
  const key = fingerprint(root);
  if (cache && cache.key === key && cache.root === root) return cache.lib;
  const lib = loadLibraryFrom(root);
  if (lib.errors.length) console.warn(`[cyberforge] content has ${lib.errors.length} validation error(s):\n` + lib.errors.slice(0, 10).join("\n"));
  cache = { key, root, lib };
  return lib;
}

export function contentStats(lib: Library) {
  const questions = lib.quests.reduce((n, q) => n + q.questions.length, 0);
  const hints = lib.quests.reduce((n, q) => n + q.questions.reduce((m, x) => m + x.hints.length, 0), 0);
  return {
    paths: lib.paths.length,
    quests: lib.quests.length,
    questions,
    hints,
    labQuests: lib.quests.filter((q) => q.lab).length,
    labEnvironments: lib.labs.size,
    ctf: lib.quests.filter((q) => q.type === "ctf").length,
    investigations: lib.quests.filter((q) => q.type === "investigation").length,
    chatbotLabs: lib.quests.filter((q) => q.chatbot).length,
    commandTasks: lib.quests.reduce((n, q) => n + q.questions.filter((x) => x.type === "command").length, 0),
    glossary: lib.glossary.length,
  };
}
