// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { LabEnv } from "../content/schema";
import { fileCommands, writeFile } from "./commands/files";
import { systemCommands } from "./commands/system";
import { textCommands } from "./commands/text";
import { fail, ok, type CmdContext, type CmdResult, type Command } from "./types";
import { LIMITS, type LabState } from "./vfs";

/**
 * forge-sh: a tiny, fully simulated shell. It interprets a documented subset of
 * commands against an in-memory filesystem. It never spawns host processes and
 * never touches the host filesystem or network.
 */

const builtins: Command[] = [
  {
    name: "help",
    summary: "list available commands",
    usage: "help [command]",
    run: (ctx) => {
      if (ctx.args[0]) {
        const c = registry.get(ctx.args[0]);
        return c ? ok(`${c.name} - ${c.summary}\nusage: ${c.usage}`) : fail(`help: no help for '${ctx.args[0]}'`);
      }
      const rows = [...registry.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => `  ${c.name.padEnd(10)} ${c.summary}`);
      return ok(
        [
          "forge-sh (simulated shell) - commands run against a virtual lab machine, never your computer.",
          "Supports pipes (|), redirection (> and >>), ; and && chaining, quotes and $VARS.",
          "",
          ...rows,
        ].join("\n"),
      );
    },
  },
  { name: "clear", summary: "clear the terminal", usage: "clear", run: () => ({ out: "", code: 0, clear: true }) },
  {
    name: "history",
    summary: "show commands run in this lab",
    usage: "history",
    run: (ctx) => ok(ctx.state.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h.cmd}`).join("\n")),
  },
  {
    name: "sudo",
    summary: "not permitted in this lab",
    usage: "sudo",
    run: (ctx) => fail(`${ctx.env.user} is not in the sudoers file. This incident will be reported.`),
  },
  {
    name: "python3",
    summary: "not available inside the simulated shell",
    usage: "python3",
    run: () =>
      fail("python3: the simulated shell cannot run Python. Use the quest's code editor (Docker sandbox, if enabled) or predict the output by reading the code.", 127),
  },
];

const registry = new Map<string, Command>();
for (const c of [...builtins, ...fileCommands, ...textCommands, ...systemCommands]) registry.set(c.name, c);
registry.set("python", builtins.find((b) => b.name === "python3")!);
registry.set("dir", registry.get("ls")!);

export function commandNames(): string[] {
  return [...registry.keys()].sort();
}

type Token = { t: "word"; v: string } | { t: "op"; v: "|" | ">" | ">>" | ";" | "&&" };

export function tokenize(line: string, vars: Record<string, string>): Token[] {
  const tokens: Token[] = [];
  let cur = "";
  let has = false;
  let i = 0;
  const push = () => {
    if (has) tokens.push({ t: "word", v: cur });
    cur = "";
    has = false;
  };
  const expand = (s: string) => s.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (_, k: string) => vars[k] ?? "");
  while (i < line.length) {
    const c = line[i];
    if (c === "'") {
      const end = line.indexOf("'", i + 1);
      if (end < 0) throw new Error("unterminated single quote");
      cur += line.slice(i + 1, end);
      has = true;
      i = end + 1;
    } else if (c === '"') {
      const end = line.indexOf('"', i + 1);
      if (end < 0) throw new Error("unterminated double quote");
      cur += expand(line.slice(i + 1, end));
      has = true;
      i = end + 1;
    } else if (c === "\\" && i + 1 < line.length) {
      cur += line[i + 1];
      has = true;
      i += 2;
    } else if (/\s/.test(c)) {
      push();
      i++;
    } else if (c === "|" || c === ";" || c === ">" || (c === "&" && line[i + 1] === "&")) {
      push();
      if (c === ">" && line[i + 1] === ">") {
        tokens.push({ t: "op", v: ">>" });
        i += 2;
      } else if (c === "&") {
        tokens.push({ t: "op", v: "&&" });
        i += 2;
      } else {
        tokens.push({ t: "op", v: c as "|" | ">" | ";" });
        i++;
      }
    } else if (c === "`" || (c === "$" && line[i + 1] === "(")) {
      throw new Error("command substitution is not supported in this lab shell");
    } else if (c === "$") {
      const m = line.slice(i).match(/^\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/);
      if (m) {
        cur += vars[m[1]] ?? "";
        has = true;
        i += m[0].length;
      } else {
        cur += c;
        has = true;
        i++;
      }
    } else {
      cur += c;
      has = true;
      i++;
    }
  }
  push();
  return tokens;
}

interface Pipeline {
  stages: string[][];
  redirect?: { file: string; append: boolean };
}

function parse(tokens: Token[]): { pipeline: Pipeline; join: ";" | "&&" | null }[] {
  const out: { pipeline: Pipeline; join: ";" | "&&" | null }[] = [];
  let stages: string[][] = [[]];
  let redirect: Pipeline["redirect"];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.t === "word") stages[stages.length - 1].push(tok.v);
    else if (tok.v === "|") {
      if (!stages[stages.length - 1].length) throw new Error("syntax error near unexpected token `|'");
      stages.push([]);
    } else if (tok.v === ">" || tok.v === ">>") {
      const next = tokens[i + 1];
      if (!next || next.t !== "word") throw new Error("syntax error: expected a file name after redirection");
      redirect = { file: next.v, append: tok.v === ">>" };
      i++;
    } else {
      if (stages.some((s) => !s.length)) throw new Error(`syntax error near unexpected token \`${tok.v}'`);
      out.push({ pipeline: { stages, redirect }, join: tok.v });
      stages = [[]];
      redirect = undefined;
    }
  }
  if (stages.length > 1 && stages.some((s) => !s.length)) throw new Error("syntax error near unexpected token `|'");
  if (stages[0].length) out.push({ pipeline: { stages, redirect }, join: null });
  return out;
}

function runPipeline(env: LabEnv, state: LabState, p: Pipeline): CmdResult {
  if (p.stages.length > LIMITS.maxPipeline) return fail("forge-sh: pipeline too long");
  let stdin: string | null = null;
  let last: CmdResult = ok("");
  const errors: string[] = [];
  for (const [name, ...args] of p.stages) {
    const cmd = registry.get(name);
    if (!cmd) return fail(`forge-sh: ${name}: command not found. Type 'help' to list the commands this lab supports.`, 127);
    const ctx: CmdContext = { env, state, args, stdin };
    last = cmd.run(ctx);
    // In a real shell stderr bypasses the pipe; we approximate by passing output along unless the stage failed outright.
    if (last.code !== 0 && p.stages.length > 1 && /: (No such file|Permission denied|usage|invalid)/i.test(last.out)) errors.push(last.out);
    stdin = last.out;
  }
  if (p.redirect) {
    const err = writeFile({ env, state, args: [], stdin: null }, p.redirect.file, last.out + (last.out ? "\n" : ""), p.redirect.append);
    if (err) return fail(err);
    return { out: errors.join("\n"), code: last.code };
  }
  return { ...last, out: [...errors, last.out].filter(Boolean).join("\n") };
}

export interface ExecResult {
  output: string;
  code: number;
  clear: boolean;
  cwd: string;
}

/** Executes one input line in the simulated shell, mutating `state` and appending to its history. */
export function execute(env: LabEnv, state: LabState, line: string): ExecResult {
  const input = line.replace(/\r/g, "");
  if (input.length > LIMITS.maxCommandLength) return { output: "forge-sh: command too long", code: 2, clear: false, cwd: state.cwd };
  if (!input.trim()) return { output: "", code: 0, clear: false, cwd: state.cwd };
  let output = "";
  let code = 0;
  let clear = false;
  try {
    const chain = parse(tokenize(input, state.vars));
    for (const { pipeline, join } of chain) {
      const r = runPipeline(env, state, pipeline);
      if (r.clear) {
        clear = true;
        output = "";
      } else if (r.out) output += (output ? "\n" : "") + r.out;
      code = r.code;
      if (join === "&&" && code !== 0) break;
    }
  } catch (e) {
    output = `forge-sh: ${(e as Error).message}`;
    code = 2;
  }
  if (output.length > LIMITS.maxOutput) output = output.slice(0, LIMITS.maxOutput) + "\n[output truncated]";
  state.history.push({ cmd: input.trim(), output, cwd: state.cwd, at: Date.now() });
  if (state.history.length > LIMITS.maxHistory) state.history.splice(0, state.history.length - LIMITS.maxHistory);
  return { output, code, clear, cwd: state.cwd };
}
