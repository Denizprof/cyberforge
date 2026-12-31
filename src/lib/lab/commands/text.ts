// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { createHash } from "node:crypto";
import { canAccess, listChildren } from "../vfs";
import { fail, ok, parseArgs, type Command } from "../types";
import { inputs, resolve } from "./files";

const lines = (s: string) => s.replace(/\n$/, "").split("\n");

function safeRegex(pattern: string, flags: string): RegExp | null {
  if (pattern.length > 200) return null;
  // Reject nested quantifiers such as (a+)+ to avoid catastrophic backtracking (ReDoS) on the server.
  if (/\([^)]*[+*}][^)]*\)\s*[+*{]/.test(pattern)) return null;
  try {
    return new RegExp(pattern, flags);
  } catch {
    return null;
  }
}

export const textCommands: Command[] = [
  {
    name: "echo",
    summary: "print text",
    usage: "echo [-n] [-e] text...",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args);
      let s = positional.join(" ");
      if (flags.has("e")) s = s.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
      return ok(s);
    },
  },
  {
    name: "head",
    summary: "first lines of input",
    usage: "head [-n N] [file]",
    run: (ctx) => {
      const { values, positional } = parseArgs(ctx.args, ["n"]);
      const n = Number(values.n ?? 10);
      if (!Number.isFinite(n) || n < 0) return fail("head: invalid number of lines");
      const { texts, errors } = inputs(ctx, positional, "head");
      return { out: [...texts.map((t) => lines(t.text).slice(0, n).join("\n")), ...errors].join("\n"), code: errors.length ? 1 : 0 };
    },
  },
  {
    name: "tail",
    summary: "last lines of input",
    usage: "tail [-n N] [file]",
    run: (ctx) => {
      const { values, positional } = parseArgs(ctx.args, ["n"]);
      const n = Number(values.n ?? 10);
      if (!Number.isFinite(n) || n < 0) return fail("tail: invalid number of lines");
      const { texts, errors } = inputs(ctx, positional, "tail");
      return { out: [...texts.map((t) => (n === 0 ? "" : lines(t.text).slice(-n).join("\n"))), ...errors].join("\n"), code: errors.length ? 1 : 0 };
    },
  },
  {
    name: "grep",
    summary: "print lines matching a pattern",
    usage: "grep [-i] [-v] [-n] [-c] [-r] [-o] [-E] pattern [file...]",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args, ["e"]);
      const [pattern, ...files] = positional;
      if (pattern === undefined) return fail("grep: usage: grep [OPTION]... PATTERN [FILE]...", 2);
      const re = safeRegex(pattern, flags.has("i") ? "i" : "");
      if (!re) return fail("grep: invalid or too complex pattern", 2);
      let targets = files;
      if (flags.has("r")) {
        targets = [];
        for (const f of files.length ? files : ["."]) {
          const root = resolve(ctx, f);
          const prefix = root === "/" ? "/" : root + "/";
          for (const [p, n] of Object.entries(ctx.state.fs)) {
            if (n.type === "file" && (p === root || p.startsWith(prefix))) {
              const parent = p.slice(0, p.lastIndexOf("/")) || "/";
              const pn = ctx.state.fs[parent];
              if (pn && canAccess(pn, ctx.env.user, ctx.env.groups, "r")) targets.push(p);
            }
          }
        }
        targets.sort();
      }
      const { texts, errors } = inputs(ctx, targets, "grep");
      const multi = texts.length > 1 || flags.has("r");
      const out: string[] = [];
      let matched = 0;
      for (const t of texts) {
        let count = 0;
        lines(t.text).forEach((line, i) => {
          const hit = re.test(line);
          if (hit === flags.has("v")) return;
          count++;
          if (flags.has("c")) return;
          const body = flags.has("o") && !flags.has("v") ? (line.match(new RegExp(re.source, re.flags + "g")) ?? []).join("\n") : line;
          out.push(`${multi ? t.name + ":" : ""}${flags.has("n") ? i + 1 + ":" : ""}${body}`);
        });
        if (flags.has("c")) out.push(`${multi ? t.name + ":" : ""}${count}`);
        matched += count;
      }
      return { out: [...out, ...errors].join("\n"), code: errors.length ? 2 : matched ? 0 : 1 };
    },
  },
  {
    name: "wc",
    summary: "count lines, words and bytes",
    usage: "wc [-l] [-w] [-c] [file]",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args);
      const { texts, errors } = inputs(ctx, positional, "wc");
      const out = texts.map((t) => {
        const l = t.text === "" ? 0 : t.text.replace(/\n$/, "").split("\n").length;
        const w = t.text.split(/\s+/).filter(Boolean).length;
        const c = Buffer.byteLength(t.text);
        const name = t.name === "(stdin)" ? "" : " " + t.name;
        if (flags.has("l")) return `${l}${name}`;
        if (flags.has("w")) return `${w}${name}`;
        if (flags.has("c")) return `${c}${name}`;
        return `${l} ${w} ${c}${name}`;
      });
      return { out: [...out, ...errors].join("\n"), code: errors.length ? 1 : 0 };
    },
  },
  {
    name: "sort",
    summary: "sort lines",
    usage: "sort [-r] [-n] [-u] [file]",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args);
      const { texts, errors } = inputs(ctx, positional, "sort");
      if (errors.length) return fail(errors.join("\n"), 2);
      let all = texts.flatMap((t) => lines(t.text));
      all.sort(flags.has("n") ? (a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b) : (a, b) => (a < b ? -1 : a > b ? 1 : 0));
      if (flags.has("r")) all.reverse();
      if (flags.has("u")) all = [...new Set(all)];
      return ok(all.join("\n"));
    },
  },
  {
    name: "uniq",
    summary: "collapse adjacent duplicate lines",
    usage: "uniq [-c] [file]",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args);
      const { texts, errors } = inputs(ctx, positional, "uniq");
      if (errors.length) return fail(errors.join("\n"));
      const out: [string, number][] = [];
      for (const l of texts.flatMap((t) => lines(t.text))) {
        if (out.length && out[out.length - 1][0] === l) out[out.length - 1][1]++;
        else out.push([l, 1]);
      }
      return ok(out.map(([l, c]) => (flags.has("c") ? `${String(c).padStart(7)} ${l}` : l)).join("\n"));
    },
  },
  {
    name: "cut",
    summary: "select fields from each line",
    usage: "cut -d DELIM -f N[,M] [file]",
    run: (ctx) => {
      const { values, positional } = parseArgs(ctx.args, ["d", "f"]);
      if (!values.f) return fail("cut: you must specify a list of fields with -f");
      const delim = values.d ?? "\t";
      const fields = values.f.split(",").map((x) => Number(x) - 1);
      if (fields.some((f) => !Number.isInteger(f) || f < 0)) return fail("cut: invalid field list");
      const { texts, errors } = inputs(ctx, positional, "cut");
      if (errors.length) return fail(errors.join("\n"));
      return ok(
        texts
          .flatMap((t) => lines(t.text))
          .map((l) => fields.map((f) => l.split(delim)[f] ?? "").join(delim))
          .join("\n"),
      );
    },
  },
  {
    name: "base64",
    summary: "encode or decode base64",
    usage: "base64 [-d] [file]",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args);
      const { texts, errors } = inputs(ctx, positional, "base64");
      if (errors.length) return fail(errors.join("\n"));
      const data = texts.map((t) => t.text).join("");
      if (flags.has("d")) {
        const clean = data.replace(/\s+/g, "");
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) return fail("base64: invalid input");
        return ok(Buffer.from(clean, "base64").toString("utf8"));
      }
      return ok(Buffer.from(data, "utf8").toString("base64"));
    },
  },
  {
    name: "rev",
    summary: "reverse each line",
    usage: "rev [file]",
    run: (ctx) => {
      const { texts, errors } = inputs(ctx, ctx.args, "rev");
      if (errors.length) return fail(errors.join("\n"));
      return ok(texts.flatMap((t) => lines(t.text)).map((l) => [...l].reverse().join("")).join("\n"));
    },
  },
  {
    name: "tr",
    summary: "translate characters (supports a-z style ranges)",
    usage: "tr SET1 SET2",
    run: (ctx) => {
      const [a, b] = ctx.args;
      if (!a || b === undefined) return fail("tr: usage: tr SET1 SET2 (reads from a pipe)");
      if (ctx.stdin === null) return fail("tr: reads from a pipe, e.g. echo uryyb | tr a-z n-za-m");
      const expand = (s: string) => s.replace(/(.)-(.)/g, (_, x: string, y: string) => {
        let r = "";
        for (let c = x.charCodeAt(0); c <= y.charCodeAt(0); c++) r += String.fromCharCode(c);
        return r;
      });
      const from = expand(a);
      const to = expand(b);
      return ok([...ctx.stdin].map((c) => (from.includes(c) ? to[Math.min(from.indexOf(c), to.length - 1)] ?? c : c)).join("").replace(/\n$/, ""));
    },
  },
  {
    name: "strings",
    summary: "print printable character sequences (4+ chars) in a file",
    usage: "strings file",
    run: (ctx) => {
      const { texts, errors } = inputs(ctx, ctx.args, "strings");
      if (errors.length) return fail(errors.join("\n"));
      return ok(texts.flatMap((t) => t.text.match(/[\x20-\x7e]{4,}/g) ?? []).join("\n"));
    },
  },
  ...(["md5sum", "sha1sum", "sha256sum"] as const).map<Command>((name) => ({
    name,
    summary: `compute ${name.replace("sum", "").toUpperCase()} hash`,
    usage: `${name} file`,
    run: (ctx) => {
      const { texts, errors } = inputs(ctx, ctx.args, name);
      const algo = name.replace("sum", "");
      return {
        out: [...texts.map((t) => `${createHash(algo).update(t.text).digest("hex")}  ${t.name === "(stdin)" ? "-" : t.name}`), ...errors].join("\n"),
        code: errors.length ? 1 : 0,
      };
    },
  })),
  {
    name: "tree",
    summary: "show a directory tree",
    usage: "tree [dir]",
    run: (ctx) => {
      const root = resolve(ctx, ctx.args[0] ?? ".");
      if (ctx.state.fs[root]?.type !== "dir") return fail(`tree: ${ctx.args[0] ?? "."}: not a directory`);
      const out = [ctx.args[0] ?? "."];
      const walk = (dir: string, indent: string, depth: number) => {
        if (depth > 6) return;
        const kids = listChildren(ctx.state.fs, dir).filter((k) => !k.split("/").pop()!.startsWith("."));
        kids.forEach((k, i) => {
          const last = i === kids.length - 1;
          const n = ctx.state.fs[k];
          out.push(`${indent}${last ? "└── " : "├── "}${k.split("/").pop()}`);
          if (n.type === "dir" && canAccess(n, ctx.env.user, ctx.env.groups, "r")) walk(k, indent + (last ? "    " : "│   "), depth + 1);
        });
      };
      walk(root, "", 0);
      return ok(out.join("\n"));
    },
  },
];
