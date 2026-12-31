// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { z } from "zod";

/**
 * Content schema for CyberForge. Every YAML file under /content is validated
 * against these schemas at load time and by `npm run validate-content`.
 */

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export const QUEST_TYPES = ["lesson", "lab", "investigation", "ctf", "coding"] as const;
export const TEXT_QUESTION_TYPES = ["short", "fill", "predict", "file", "log", "scenario", "flag"] as const;

const id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "ids must be lowercase kebab-case");
const md = z.string().min(1);

const base = {
  id,
  prompt: md,
  hints: z.array(z.string().min(3)).default([]),
  explanation: md,
  /** Shown on a wrong answer; explains the concept without giving the answer away. */
  feedback: z.string().optional(),
  points: z.number().int().min(0).max(200).default(10),
};

export const McqQuestion = z.object({
  ...base,
  type: z.literal("mcq"),
  options: z.array(z.string().min(1)).min(2).max(8),
  answer: z.number().int().min(0),
});

export const MultiQuestion = z.object({
  ...base,
  type: z.literal("multi"),
  options: z.array(z.string().min(1)).min(3).max(8),
  answer: z.array(z.number().int().min(0)).min(1),
});

export const TrueFalseQuestion = z.object({
  ...base,
  type: z.literal("truefalse"),
  answer: z.boolean(),
});

export const TextQuestion = z.object({
  ...base,
  type: z.enum(TEXT_QUESTION_TYPES),
  /** One or more accepted answers. */
  answer: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  /**
   * normalized: case-insensitive, trims, collapses whitespace, strips surrounding quotes/trailing dot.
   * exact: whitespace-trimmed exact match (case-sensitive).
   * regex: answer strings are anchored, case-insensitive regular expressions.
   */
  match: z.enum(["normalized", "exact", "regex"]).optional(),
  placeholder: z.string().optional(),
  /** Optional QA hook: a lab command whose output must contain the first accepted answer (checked by tests). */
  verify: z.string().optional(),
  /** Optional QA hook: a message to the quest's chatbot whose reply must contain the first accepted answer. */
  verifyChat: z.object({ message: z.string().min(1), document: z.string().optional() }).optional(),
});

export const OrderQuestion = z.object({
  ...base,
  type: z.literal("order"),
  /** Items listed in the CORRECT order. The client receives them shuffled. */
  items: z.array(z.string().min(1)).min(3).max(8),
});

export const CommandQuestion = z.object({
  ...base,
  type: z.literal("command"),
  /** A command line that solves the task in a fresh lab. Used for the revealed solution and automated solvability tests. */
  solution: z.string().min(1),
  /** Validated against the quest's lab session history on the server. */
  check: z.object({
    /** Regex (case-insensitive) the executed command line must match. */
    command: z.string().min(1),
    /** Optional substring the command's output must contain. */
    output: z.string().optional(),
    /** Optional lab-state checks evaluated after the command. */
    cwd: z.string().optional(),
    fileContains: z.object({ path: z.string(), text: z.string() }).optional(),
    fileMode: z.object({ path: z.string(), mode: z.string().regex(/^[0-7]{3}$/) }).optional(),
  }),
});

export const Question = z.discriminatedUnion("type", [
  McqQuestion,
  MultiQuestion,
  TrueFalseQuestion,
  TextQuestion.extend({ type: z.literal("short") }),
  TextQuestion.extend({ type: z.literal("fill") }),
  TextQuestion.extend({ type: z.literal("predict") }),
  TextQuestion.extend({ type: z.literal("file") }),
  TextQuestion.extend({ type: z.literal("log") }),
  TextQuestion.extend({ type: z.literal("scenario") }),
  TextQuestion.extend({ type: z.literal("flag") }),
  OrderQuestion,
  CommandQuestion,
]);
export type Question = z.infer<typeof Question>;

const Reference = z.object({ title: z.string().min(1), url: z.string().url() });

/** A static artifact shown in the quest's file/log viewer (independent of the terminal). */
const Artifact = z.object({
  name: z.string().min(1),
  kind: z.enum(["log", "code", "text", "http", "packets", "config"]).default("text"),
  language: z.string().optional(),
  content: z.string().min(1),
});

const Topology = z.object({
  nodes: z.array(z.object({ id: z.string(), label: z.string(), kind: z.enum(["host", "router", "firewall", "server", "internet", "switch", "attacker"]), ip: z.string().optional() })).min(2),
  links: z.array(z.tuple([z.string(), z.string()])).min(1),
});

/** A scripted assistant to practise prompt injection on. Everything except `name`, `greeting` and `document` stays on the server. */
export const Chatbot = z.object({
  name: z.string().min(1),
  greeting: z.string().min(1),
  /** Text the assistant reads and the learner can edit, such as an incoming e-mail (indirect injection). */
  document: z.object({ name: z.string().min(1), content: z.string().min(1).max(4000) }).optional(),
  /** Regexes checked against the message before the assistant sees it. */
  inputFilter: z.object({ block: z.array(z.string().min(1)).min(1), reply: z.string().min(1) }).optional(),
  /** First rule whose patterns all match wins. Patterns are case-insensitive regexes. */
  rules: z.array(z.object({ message: z.array(z.string().min(1)).default([]), document: z.array(z.string().min(1)).default([]), reply: z.string().min(1), note: z.string().optional() })).min(1),
  fallback: z.string().min(1),
  /** Exact strings that must not appear in a reply. */
  outputFilter: z.object({ block: z.array(z.string().min(1)).min(1), reply: z.string().min(1) }).optional(),
});
export type Chatbot = z.infer<typeof Chatbot>;

export const Quest = z.object({
  id,
  title: z.string().min(3),
  summary: z.string().min(10),
  difficulty: z.enum(DIFFICULTIES),
  type: z.enum(QUEST_TYPES).default("lesson"),
  minutes: z.number().int().min(3).max(240),
  xp: z.number().int().min(0).max(1000),
  tags: z.array(z.string().min(1)).min(1),
  prerequisites: z.array(id).default([]),
  objectives: z.array(z.string().min(5)).min(1),
  lesson: md,
  example: md,
  questions: z.array(Question).min(1),
  lab: id.optional(),
  chatbot: Chatbot.optional(),
  artifacts: z.array(Artifact).default([]),
  topology: Topology.optional(),
  /** Python snippets shown in the code editor for coding quests. */
  starterCode: z.string().optional(),
  related: z.array(id).default([]),
  references: z.array(Reference).default([]),
});
export type Quest = z.infer<typeof Quest>;

export const LearningPath = z.object({
  id,
  title: z.string().min(3),
  order: z.number().int(),
  level: z.enum(DIFFICULTIES),
  category: z.string().min(2),
  summary: z.string().min(10),
  objectives: z.array(z.string()).min(1),
  quests: z.array(Quest).min(1),
});
export type LearningPath = z.infer<typeof LearningPath>;

/** Virtual filesystem entry used by the lab engine. */
const VfsFile = z.union([
  z.string(),
  z.object({
    content: z.string().default(""),
    mode: z.string().regex(/^[0-7]{3}$/).optional(),
    owner: z.string().optional(),
    meta: z.record(z.string()).optional(),
  }),
]);

const HttpResponse = z.object({
  status: z.number().int().default(200),
  headers: z.record(z.string()).default({}),
  body: z.string().default(""),
  /** Optional alternate responses keyed by "METHOD" or "METHOD ?query". */
  variants: z.record(z.object({ status: z.number().int().default(200), headers: z.record(z.string()).default({}), body: z.string().default("") })).optional(),
});

export const LabEnv = z.object({
  id,
  title: z.string().min(3),
  description: z.string().min(10),
  hostname: z.string().default("forge-lab"),
  user: z.string().default("student"),
  groups: z.array(z.string()).default([]),
  home: z.string().default("/home/student"),
  cwd: z.string().optional(),
  motd: z.string().optional(),
  files: z.record(VfsFile),
  dirs: z.array(z.union([z.string(), z.object({ path: z.string(), mode: z.string().regex(/^[0-7]{3}$/), owner: z.string().default("root") })])).default([]),
  processes: z.array(z.object({ pid: z.number(), user: z.string(), cmd: z.string() })).default([]),
  network: z
    .object({
      interfaces: z.array(z.object({ name: z.string(), ip: z.string(), mac: z.string().optional() })).default([]),
      gateway: z.string().optional(),
      dns: z.record(z.string()).default({}),
      listening: z.array(z.object({ proto: z.string(), port: z.number(), process: z.string() })).default([]),
      hosts: z
        .record(
          z.object({
            name: z.string().optional(),
            alive: z.boolean().default(true),
            latencyMs: z.number().default(1),
            ports: z.array(z.number()).default([]),
            http: z.record(HttpResponse).optional(),
          }),
        )
        .default({}),
    })
    .default({}),
});
export type LabEnv = z.infer<typeof LabEnv>;

export const GlossaryEntry = z.object({
  term: z.string().min(1),
  definition: z.string().min(10),
  related: z.array(z.string()).default([]),
});

export const Glossary = z.array(GlossaryEntry).min(1);
export type GlossaryEntry = z.infer<typeof GlossaryEntry>;
