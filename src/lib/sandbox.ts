// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

/**
 * Optional real Python execution inside a locked-down Docker container.
 * - never uses a shell; arguments are passed as an array
 * - the code is piped over stdin, never interpolated into a command line
 * - no network, read-only root fs, non-root user, no capabilities, memory/CPU/PID limits, hard timeout
 * - no host volumes, no environment variables, no Docker socket
 */
export const SANDBOX_IMAGE = process.env.CYBERFORGE_SANDBOX_IMAGE ?? "python:3.12-alpine";
const TIMEOUT_MS = 8000;
const MAX_CODE = 20_000;
const MAX_OUTPUT = 20_000;

export function sandboxStatus(): { docker: boolean; image: boolean; detail: string } {
  const v = spawnSync("docker", ["version", "--format", "{{.Server.Version}}"], { timeout: 5000, encoding: "utf8", shell: false });
  if (v.status !== 0) return { docker: false, image: false, detail: "Docker engine not reachable (is Docker Desktop running?)" };
  const img = spawnSync("docker", ["image", "inspect", SANDBOX_IMAGE], { timeout: 5000, encoding: "utf8", shell: false });
  if (img.status !== 0) return { docker: true, image: false, detail: `Docker ${v.stdout.trim()} found, but image ${SANDBOX_IMAGE} is not present. Run: docker pull ${SANDBOX_IMAGE}` };
  return { docker: true, image: true, detail: `Docker ${v.stdout.trim()} with ${SANDBOX_IMAGE}` };
}

export function sandboxArgs(name = "cf-sandbox"): string[] {
  return [
    "run", "--rm", "-i", "--name", name,
    "--network", "none",
    "--read-only",
    "--tmpfs", "/tmp:rw,noexec,nosuid,size=8m",
    "--memory", "128m", "--memory-swap", "128m",
    "--cpus", "0.5",
    "--pids-limit", "32",
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "--user", "65534:65534",
    "--env", "PYTHONDONTWRITEBYTECODE=1",
    SANDBOX_IMAGE,
    "python3", "-I", "-",
  ];
}

export function runPython(code: string): Promise<{ stdout: string; stderr: string; exitCode: number | null; timedOut: boolean }> {
  if (typeof code !== "string" || code.length > MAX_CODE) return Promise.reject(new Error("code too long"));
  return new Promise((resolve) => {
    // Only what the docker CLI itself needs; none of these reach the container.
    const cliEnv: Record<string, string> = {};
    for (const k of ["PATH", "SystemRoot", "USERPROFILE", "HOME", "APPDATA", "LOCALAPPDATA", "DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_CONFIG"]) {
      if (process.env[k]) cliEnv[k] = process.env[k]!;
    }
    const name = `cf-sandbox-${randomBytes(6).toString("hex")}`;
    const child = spawn("docker", sandboxArgs(name), { shell: false, env: cliEnv as NodeJS.ProcessEnv, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      // Killing the CLI alone would leave the container running; kill the container by name.
      spawn("docker", ["kill", name], { shell: false, env: cliEnv as NodeJS.ProcessEnv, windowsHide: true, stdio: "ignore" });
      child.kill("SIGKILL");
    }, TIMEOUT_MS);
    child.stdout.on("data", (d: Buffer) => (stdout = (stdout + d).slice(0, MAX_OUTPUT)));
    child.stderr.on("data", (d: Buffer) => (stderr = (stderr + d).slice(0, MAX_OUTPUT)));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ stdout, stderr: String(e.message), exitCode: null, timedOut });
    });
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode, timedOut });
    });
    child.stdin.end(code);
  });
}
