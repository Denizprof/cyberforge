// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { LabEnv } from "../content/schema";

/** A serializable in-memory filesystem. Nothing here ever touches the host disk. */
export interface VNode {
  type: "file" | "dir";
  content?: string;
  mode: string;
  owner: string;
  mtime: string;
  meta?: Record<string, string>;
}

export interface LabState {
  envId: string;
  cwd: string;
  fs: Record<string, VNode>;
  history: { cmd: string; output: string; cwd: string; at: number }[];
  /** Environment variables visible to the simulated shell (never the host's). */
  vars: Record<string, string>;
}

export const LIMITS = {
  maxCommandLength: 1000,
  maxOutput: 64_000,
  maxHistory: 300,
  maxFiles: 2000,
  maxFileSize: 256_000,
  maxPipeline: 8,
};

const FIXED_TIME = "2026-03-14T09:26:53Z";

export function normalizePath(p: string, cwd: string, home: string): string {
  let input = p.trim();
  if (input === "~" || input.startsWith("~/")) input = home + input.slice(1);
  const abs = input.startsWith("/") ? input : `${cwd}/${input}`;
  const parts: string[] = [];
  for (const seg of abs.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop(); // cannot escape "/" — the virtual root is the only root
    else parts.push(seg);
  }
  return "/" + parts.join("/");
}

export function parentOf(p: string): string {
  if (p === "/") return "/";
  const i = p.lastIndexOf("/");
  return i <= 0 ? "/" : p.slice(0, i);
}

export function baseName(p: string): string {
  return p === "/" ? "/" : p.slice(p.lastIndexOf("/") + 1);
}

function ensureDir(fs: Record<string, VNode>, dir: string, owner: string) {
  const parts = dir.split("/").filter(Boolean);
  let cur = "";
  if (!fs["/"]) fs["/"] = { type: "dir", mode: "755", owner: "root", mtime: FIXED_TIME };
  for (const part of parts) {
    cur += "/" + part;
    if (!fs[cur]) fs[cur] = { type: "dir", mode: "755", owner, mtime: FIXED_TIME };
  }
}

export function createState(env: LabEnv): LabState {
  const fs: Record<string, VNode> = {};
  ensureDir(fs, "/", "root");
  for (const d of ["/bin", "/etc", "/tmp", "/var/log", "/usr/bin", env.home]) ensureDir(fs, d, d.startsWith(env.home) ? env.user : "root");
  for (const d of env.dirs) {
    if (typeof d === "string") ensureDir(fs, d, d.startsWith(env.home) ? env.user : "root");
    else {
      ensureDir(fs, d.path, d.owner);
      fs[d.path] = { ...fs[d.path], mode: d.mode, owner: d.owner };
    }
  }
  for (const [rawPath, def] of Object.entries(env.files)) {
    const p = normalizePath(rawPath, "/", env.home);
    const owner = typeof def === "string" ? (p.startsWith(env.home) ? env.user : "root") : def.owner ?? (p.startsWith(env.home) ? env.user : "root");
    if (!fs[parentOf(p)]) ensureDir(fs, parentOf(p), p.startsWith(env.home) ? env.user : "root");
    fs[p] =
      typeof def === "string"
        ? { type: "file", content: def, mode: "644", owner, mtime: FIXED_TIME }
        : { type: "file", content: def.content, mode: def.mode ?? "644", owner, mtime: FIXED_TIME, meta: def.meta };
  }
  fs["/tmp"].mode = "777";
  return {
    envId: env.id,
    cwd: env.cwd ?? env.home,
    fs,
    history: [],
    vars: { USER: env.user, HOME: env.home, HOSTNAME: env.hostname, SHELL: "/bin/forge-sh", PATH: "/usr/bin:/bin" },
  };
}

export function listChildren(fs: Record<string, VNode>, dir: string): string[] {
  const prefix = dir === "/" ? "/" : dir + "/";
  return Object.keys(fs)
    .filter((p) => p !== dir && p.startsWith(prefix) && !p.slice(prefix.length).includes("/"))
    .sort();
}

/** Simulated permission check: owner bits for the owner, "other" bits for everyone else; root bypasses. */
export function canAccess(node: VNode, user: string, groups: string[], want: "r" | "w" | "x"): boolean {
  if (user === "root") return true;
  const digits = node.mode.split("").map(Number);
  const bit = want === "r" ? 4 : want === "w" ? 2 : 1;
  const d = node.owner === user ? digits[0] : groups.includes(node.owner) ? digits[1] : digits[2];
  return (d & bit) !== 0;
}

export function modeString(node: VNode): string {
  const chars = node.mode
    .split("")
    .map(Number)
    .map((d) => `${d & 4 ? "r" : "-"}${d & 2 ? "w" : "-"}${d & 1 ? "x" : "-"}`)
    .join("");
  return (node.type === "dir" ? "d" : "-") + chars;
}
