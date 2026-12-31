// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { LabEnv } from "../content/schema";
import type { LabState } from "./vfs";

export interface CmdContext {
  env: LabEnv;
  state: LabState;
  args: string[];
  /** Output of the previous command in a pipeline, or null when reading from a terminal. */
  stdin: string | null;
}

export interface CmdResult {
  out: string;
  code: number;
  clear?: boolean;
}

export interface Command {
  name: string;
  summary: string;
  usage: string;
  run(ctx: CmdContext): CmdResult;
}

export const ok = (out: string): CmdResult => ({ out, code: 0 });
export const fail = (out: string, code = 1): CmdResult => ({ out, code });

/** Splits short flags (-la => l, a) and collects positional args. Supports `--` and flags with values. */
export function parseArgs(args: string[], withValue: string[] = []) {
  const flags = new Set<string>();
  const values: Record<string, string> = {};
  const positional: string[] = [];
  let endOfFlags = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (endOfFlags || !a.startsWith("-") || a === "-") {
      positional.push(a);
      continue;
    }
    if (a === "--") {
      endOfFlags = true;
      continue;
    }
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (withValue.includes(k) && v === undefined) values[k] = args[++i] ?? "";
      else if (v !== undefined) values[k] = v;
      else flags.add(k);
      continue;
    }
    if (/^-\d+$/.test(a)) {
      values["n"] = a.slice(1);
      continue;
    }
    const chars = a.slice(1);
    for (let j = 0; j < chars.length; j++) {
      const c = chars[j];
      if (withValue.includes(c)) {
        values[c] = chars.slice(j + 1) || args[++i] || "";
        break;
      }
      flags.add(c);
    }
  }
  return { flags, values, positional };
}
