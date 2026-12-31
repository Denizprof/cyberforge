// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { baseName, canAccess, listChildren, LIMITS, modeString, normalizePath, parentOf, type VNode } from "../vfs";
import { fail, ok, parseArgs, type CmdContext, type Command } from "../types";

export function resolve(ctx: CmdContext, p: string) {
  return normalizePath(p, ctx.state.cwd, ctx.env.home);
}

/** Checks that every ancestor directory is traversable (x) for the simulated user. */
function traversable(ctx: CmdContext, path: string): boolean {
  let cur = parentOf(path);
  while (true) {
    const n = ctx.state.fs[cur];
    if (n && !canAccess(n, ctx.env.user, ctx.env.groups, "x")) return false;
    if (cur === "/") return true;
    cur = parentOf(cur);
  }
}

/** Reads a file honoring simulated permissions. Returns string or an error message. */
export function readFile(ctx: CmdContext, p: string, cmd: string): { content?: string; error?: string } {
  const path = resolve(ctx, p);
  const node = ctx.state.fs[path];
  if (!node) return { error: `${cmd}: ${p}: No such file or directory` };
  if (!traversable(ctx, path)) return { error: `${cmd}: ${p}: Permission denied` };
  if (node.type === "dir") return { error: `${cmd}: ${p}: Is a directory` };
  if (!canAccess(node, ctx.env.user, ctx.env.groups, "r")) return { error: `${cmd}: ${p}: Permission denied` };
  return { content: node.content ?? "" };
}

/** Input for text filters: files given as args, or stdin. */
export function inputs(ctx: CmdContext, files: string[], cmd: string): { texts: { name: string; text: string }[]; errors: string[] } {
  const errors: string[] = [];
  const texts: { name: string; text: string }[] = [];
  if (files.length === 0) {
    if (ctx.stdin === null) errors.push(`${cmd}: no input file given (this simulated shell has no interactive stdin)`);
    else texts.push({ name: "(stdin)", text: ctx.stdin });
  }
  for (const f of files) {
    const r = readFile(ctx, f, cmd);
    if (r.error) errors.push(r.error);
    else texts.push({ name: f, text: r.content! });
  }
  return { texts, errors };
}

export function writeFile(ctx: CmdContext, p: string, content: string, append: boolean): string | null {
  const path = resolve(ctx, p);
  const fs = ctx.state.fs;
  const parent = fs[parentOf(path)];
  if (!parent || parent.type !== "dir") return `forge-sh: ${p}: No such file or directory`;
  const existing = fs[path];
  if (existing?.type === "dir") return `forge-sh: ${p}: Is a directory`;
  if (existing && !canAccess(existing, ctx.env.user, ctx.env.groups, "w")) return `forge-sh: ${p}: Permission denied`;
  if (!existing && !canAccess(parent, ctx.env.user, ctx.env.groups, "w")) return `forge-sh: ${p}: Permission denied`;
  if (!existing && Object.keys(fs).length >= LIMITS.maxFiles) return `forge-sh: ${p}: lab file limit reached`;
  const next = append ? (existing?.content ?? "") + content : content;
  if (next.length > LIMITS.maxFileSize) return `forge-sh: ${p}: file too large for the lab sandbox`;
  fs[path] = existing ? { ...existing, content: next } : { type: "file", content: next, mode: "644", owner: ctx.env.user, mtime: new Date().toISOString() };
  return null;
}

const lsLine = (name: string, n: VNode) => {
  const size = n.type === "dir" ? 4096 : (n.content ?? "").length;
  return `${modeString(n)} 1 ${n.owner.padEnd(8)} ${n.owner.padEnd(8)} ${String(size).padStart(6)} Mar 14 09:26 ${name}${n.type === "dir" ? "/" : ""}`;
};

export const fileCommands: Command[] = [
  {
    name: "pwd",
    summary: "print the current working directory",
    usage: "pwd",
    run: (ctx) => ok(ctx.state.cwd),
  },
  {
    name: "cd",
    summary: "change directory",
    usage: "cd [dir]   (cd with no argument goes home; .. goes up)",
    run: (ctx) => {
      const target = ctx.args[0] ?? ctx.env.home;
      const path = resolve(ctx, target === "-" ? ctx.env.home : target);
      const node = ctx.state.fs[path];
      if (!node) return fail(`cd: ${target}: No such file or directory`);
      if (node.type !== "dir") return fail(`cd: ${target}: Not a directory`);
      if (!canAccess(node, ctx.env.user, ctx.env.groups, "x") || !traversable(ctx, path)) return fail(`cd: ${target}: Permission denied`);
      ctx.state.cwd = path;
      return ok("");
    },
  },
  {
    name: "ls",
    summary: "list directory contents",
    usage: "ls [-l] [-a] [path...]",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args);
      const targets = positional.length ? positional : ["."];
      const out: string[] = [];
      let code = 0;
      for (const t of targets) {
        const path = resolve(ctx, t);
        const node = ctx.state.fs[path];
        if (!node) {
          out.push(`ls: cannot access '${t}': No such file or directory`);
          code = 2;
          continue;
        }
        if (node.type === "file") {
          out.push(flags.has("l") ? lsLine(t, node) : t);
          continue;
        }
        if (!canAccess(node, ctx.env.user, ctx.env.groups, "r") || !traversable(ctx, path)) {
          out.push(`ls: cannot open directory '${t}': Permission denied`);
          code = 2;
          continue;
        }
        if (targets.length > 1) out.push(`${t}:`);
        let children = listChildren(ctx.state.fs, path);
        if (!flags.has("a")) children = children.filter((c) => !baseName(c).startsWith("."));
        if (flags.has("l")) {
          out.push(`total ${children.length}`);
          if (flags.has("a")) out.push(lsLine(".", node));
          for (const c of children) out.push(lsLine(baseName(c), ctx.state.fs[c]));
        } else {
          const names = children.map((c) => baseName(c) + (ctx.state.fs[c].type === "dir" ? "/" : ""));
          if (flags.has("a")) names.unshift("./", "../");
          if (names.length) out.push(names.join("  "));
        }
      }
      return { out: out.join("\n"), code };
    },
  },
  {
    name: "cat",
    summary: "print file contents",
    usage: "cat [-n] file...",
    run: (ctx) => {
      const { flags, positional } = parseArgs(ctx.args);
      const { texts, errors } = inputs(ctx, positional, "cat");
      let body = texts.map((t) => t.text.replace(/\n$/, "")).join("\n");
      if (flags.has("n")) body = body.split("\n").map((l, i) => `${String(i + 1).padStart(6)}  ${l}`).join("\n");
      return { out: [body, ...errors].filter(Boolean).join("\n"), code: errors.length ? 1 : 0 };
    },
  },
  {
    name: "find",
    summary: "search for files in a directory hierarchy",
    usage: "find [path] [-name pattern] [-type f|d] [-perm mode] [-user name]",
    run: (ctx) => {
      const start = ctx.args[0] && !ctx.args[0].startsWith("-") ? ctx.args[0] : ".";
      const rest = ctx.args[0] && !ctx.args[0].startsWith("-") ? ctx.args.slice(1) : ctx.args;
      const opts: Record<string, string> = {};
      for (let i = 0; i < rest.length; i += 2) {
        if (!["-name", "-iname", "-type", "-perm", "-user"].includes(rest[i])) return fail(`find: unknown predicate '${rest[i]}'`);
        opts[rest[i]] = rest[i + 1] ?? "";
      }
      const root = resolve(ctx, start);
      if (!ctx.state.fs[root]) return fail(`find: '${start}': No such file or directory`);
      const glob = (pat: string, flags: string) => new RegExp("^" + pat.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", flags);
      const results: string[] = [];
      const denied: string[] = [];
      const prefix = root === "/" ? "/" : root + "/";
      const paths = Object.keys(ctx.state.fs).filter((p) => p === root || p.startsWith(prefix)).sort();
      for (const p of paths) {
        const n = ctx.state.fs[p];
        // skip anything inside an unreadable directory
        const parentDenied = denied.some((d) => p.startsWith(d + "/"));
        if (parentDenied) continue;
        if (n.type === "dir" && p !== root && !canAccess(n, ctx.env.user, ctx.env.groups, "r")) denied.push(p);
        if (opts["-name"] && !glob(opts["-name"], "").test(baseName(p))) continue;
        if (opts["-iname"] && !glob(opts["-iname"], "i").test(baseName(p))) continue;
        if (opts["-type"] && (opts["-type"] === "f" ? n.type !== "file" : n.type !== "dir")) continue;
        if (opts["-user"] && n.owner !== opts["-user"]) continue;
        if (opts["-perm"]) {
          const want = opts["-perm"].replace(/^[-/]/, "");
          if (opts["-perm"].startsWith("-")) {
            const w = parseInt(want, 8);
            if ((parseInt(n.mode, 8) & w) !== w) continue;
          } else if (n.mode !== want.padStart(3, "0").slice(-3)) continue;
        }
        results.push(root === "/" ? p : start.replace(/\/+$/, "") + p.slice(root.length));
      }
      const errs = denied.map((d) => `find: '${d}': Permission denied`);
      return { out: [...results, ...errs].join("\n"), code: errs.length ? 1 : 0 };
    },
  },
  {
    name: "touch",
    summary: "create an empty file",
    usage: "touch file",
    run: (ctx) => {
      if (!ctx.args[0]) return fail("touch: missing file operand");
      for (const f of ctx.args) {
        if (ctx.state.fs[resolve(ctx, f)]) continue;
        const err = writeFile(ctx, f, "", false);
        if (err) return fail(err.replace("forge-sh", "touch"));
      }
      return ok("");
    },
  },
  {
    name: "mkdir",
    summary: "create a directory",
    usage: "mkdir dir",
    run: (ctx) => {
      if (!ctx.args[0]) return fail("mkdir: missing operand");
      for (const d of ctx.args.filter((a) => !a.startsWith("-"))) {
        const path = resolve(ctx, d);
        const parent = ctx.state.fs[parentOf(path)];
        if (ctx.state.fs[path]) return fail(`mkdir: cannot create directory '${d}': File exists`);
        if (!parent) return fail(`mkdir: cannot create directory '${d}': No such file or directory`);
        if (!canAccess(parent, ctx.env.user, ctx.env.groups, "w")) return fail(`mkdir: cannot create directory '${d}': Permission denied`);
        ctx.state.fs[path] = { type: "dir", mode: "755", owner: ctx.env.user, mtime: new Date().toISOString() };
      }
      return ok("");
    },
  },
  {
    name: "rm",
    summary: "remove a file inside the lab sandbox",
    usage: "rm file",
    run: (ctx) => {
      const { positional } = parseArgs(ctx.args);
      if (!positional.length) return fail("rm: missing operand");
      for (const f of positional) {
        const path = resolve(ctx, f);
        const n = ctx.state.fs[path];
        if (!n) return fail(`rm: cannot remove '${f}': No such file or directory`);
        if (n.type === "dir") return fail(`rm: cannot remove '${f}': Is a directory`);
        const parent = ctx.state.fs[parentOf(path)];
        if (!canAccess(parent, ctx.env.user, ctx.env.groups, "w")) return fail(`rm: cannot remove '${f}': Permission denied`);
        delete ctx.state.fs[path];
      }
      return ok("");
    },
  },
  {
    name: "chmod",
    summary: "change file mode bits (octal only)",
    usage: "chmod 640 file",
    run: (ctx) => {
      const [mode, ...files] = ctx.args;
      if (!mode || !files.length) return fail("chmod: usage: chmod MODE FILE");
      let m = mode;
      if (/^[0-7]{4}$/.test(m)) m = m.slice(1);
      if (!/^[0-7]{3}$/.test(m)) return fail(`chmod: this lab supports octal modes only (e.g. 640), got '${mode}'`);
      for (const f of files) {
        const n = ctx.state.fs[resolve(ctx, f)];
        if (!n) return fail(`chmod: cannot access '${f}': No such file or directory`);
        if (n.owner !== ctx.env.user && ctx.env.user !== "root") return fail(`chmod: changing permissions of '${f}': Operation not permitted`);
        n.mode = m;
      }
      return ok("");
    },
  },
  {
    name: "stat",
    summary: "display file status",
    usage: "stat file",
    run: (ctx) => {
      if (!ctx.args[0]) return fail("stat: missing operand");
      const n = ctx.state.fs[resolve(ctx, ctx.args[0])];
      if (!n) return fail(`stat: cannot statx '${ctx.args[0]}': No such file or directory`);
      return ok(
        [
          `  File: ${ctx.args[0]}`,
          `  Size: ${(n.content ?? "").length}\tType: ${n.type === "dir" ? "directory" : "regular file"}`,
          `Access: (0${n.mode}/${modeString(n)})  Uid: (${n.owner})`,
          `Modify: ${n.mtime}`,
        ].join("\n"),
      );
    },
  },
  {
    name: "file",
    summary: "guess a file's type",
    usage: "file path",
    run: (ctx) => {
      if (!ctx.args[0]) return fail("file: missing operand");
      const out: string[] = [];
      for (const a of ctx.args) {
        const n = ctx.state.fs[resolve(ctx, a)];
        if (!n) out.push(`${a}: cannot open (No such file or directory)`);
        else if (n.type === "dir") out.push(`${a}: directory`);
        else if (n.meta?.filetype) out.push(`${a}: ${n.meta.filetype}`);
        else {
          const c = n.content ?? "";
          const kind = c.startsWith("#!/bin/bash") || c.startsWith("#!/bin/sh")
            ? "Bourne-Again shell script, ASCII text executable"
            : c.startsWith("#!/usr/bin/env python") || c.startsWith("#!/usr/bin/python")
              ? "Python script, ASCII text executable"
              : c.trim().startsWith("{")
                ? "JSON text data"
                : c.length === 0
                  ? "empty"
                  : "ASCII text";
          out.push(`${a}: ${kind}`);
        }
      }
      return ok(out.join("\n"));
    },
  },
  {
    name: "exiftool",
    summary: "show metadata recorded for a lab file (simulated)",
    usage: "exiftool file",
    run: (ctx) => {
      if (!ctx.args[0]) return fail("exiftool: missing file");
      const path = resolve(ctx, ctx.args[0]);
      const n = ctx.state.fs[path];
      if (!n || n.type !== "file") return fail(`Error: File not found - ${ctx.args[0]}`);
      const lines = [`File Name                       : ${baseName(path)}`, `File Size                       : ${(n.content ?? "").length} bytes`];
      for (const [k, v] of Object.entries(n.meta ?? {})) if (k !== "filetype") lines.push(`${k.padEnd(32)}: ${v}`);
      return ok(lines.join("\n"));
    },
  },
];
