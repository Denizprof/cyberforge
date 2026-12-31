// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadLibraryFrom } from "@/lib/content/loader";
import { execute } from "@/lib/lab/shell";
import { createState, normalizePath } from "@/lib/lab/vfs";

const lib = loadLibraryFrom(path.join(process.cwd(), "content"));
const env = lib.labs.get("linux-basics")!;
const fresh = () => createState(env);

describe("forge-sh simulated shell", () => {
  it("navigates and lists", () => {
    const s = fresh();
    expect(execute(env, s, "pwd").output).toBe("/home/student");
    execute(env, s, "cd notes");
    expect(s.cwd).toBe("/home/student/notes");
    expect(execute(env, s, "ls").output).toContain("todo.txt");
  });

  it("supports pipes, redirection and chaining", () => {
    const s = fresh();
    expect(execute(env, s, "grep ERROR /var/log/app.log | wc -l").output).toBe("4");
    execute(env, s, "echo hi > /tmp/x.txt && cat /tmp/x.txt");
    expect(s.fs["/tmp/x.txt"].content).toBe("hi\n");
    expect(execute(env, s, "cd /nope && pwd").output).not.toContain("/home");
  });

  it("enforces simulated permissions", () => {
    const s = fresh();
    expect(execute(env, s, "cat /etc/shadow").output).toMatch(/Permission denied/);
    expect(execute(env, s, "ls /root").output).toMatch(/Permission denied/);
    expect(execute(env, s, "cat /root/root-only.txt").output).toMatch(/Permission denied/);
  });

  it("cannot escape the virtual root or touch the host filesystem", () => {
    expect(normalizePath("../../../../etc/passwd", "/home/student", "/home/student")).toBe("/etc/passwd");
    const s = fresh();
    const out = execute(env, s, "cat ../../../../../../Windows/win.ini").output;
    expect(out).toMatch(/No such file/);
    expect(execute(env, s, "cat C:\\Windows\\win.ini").output).toMatch(/No such file/);
  });

  it("never runs host commands or exposes host environment", () => {
    const s = fresh();
    expect(execute(env, s, "node -e 1").code).toBe(127);
    expect(execute(env, s, "powershell whoami").code).toBe(127);
    expect(execute(env, s, "echo $(whoami)").output).toMatch(/not supported/);
    const envOut = execute(env, s, "env").output;
    expect(envOut).not.toContain(process.env.PATH ?? "__none__");
    expect(execute(env, s, "echo $PATH").output).toBe("/usr/bin:/bin");
  });

  it("only reaches simulated hosts", () => {
    const s = fresh();
    expect(execute(env, s, "curl http://example.com/").output).toMatch(/Could not resolve/);
    expect(execute(env, s, "ping 8.8.8.8").output).toMatch(/only hosts inside this lab/);
  });

  it("limits command length, output and dangerous regexes", () => {
    const s = fresh();
    expect(execute(env, s, "echo " + "a".repeat(2000)).output).toMatch(/too long/);
    expect(execute(env, s, "grep '(a+)+$' /var/log/app.log").output).toMatch(/invalid or too complex/);
  });

  it("does not leak state between quests", () => {
    const a = fresh();
    execute(env, a, "rm /home/student/welcome.txt");
    expect(fresh().fs["/home/student/welcome.txt"]).toBeDefined();
  });
});
