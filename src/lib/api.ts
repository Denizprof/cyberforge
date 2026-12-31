// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { NextResponse } from "next/server";
import { ProgressError } from "./progress";

const MAX_BODY = 2_000_000;

/**
 * Rejects cross-site requests. The app is single-user and has no login, so any web page the
 * user visits could otherwise POST to localhost; requiring a same-origin Origin header blocks that.
 */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin) {
    if (req.headers.get("sec-fetch-site") === "cross-site") throw new ProgressError("cross-site request blocked", 403);
    return;
  }
  let originHost: string | null = null;
  try {
    originHost = new URL(origin).host;
  } catch {
    originHost = null;
  }
  if (!originHost || originHost !== host) throw new ProgressError("cross-site request blocked", 403);
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  assertSameOrigin(req);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) throw new ProgressError("request too large", 413);
  const text = await req.text();
  if (text.length > MAX_BODY) throw new ProgressError("request too large", 413);
  let v: unknown;
  try {
    v = JSON.parse(text || "{}");
  } catch {
    throw new ProgressError("invalid JSON body", 400);
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new ProgressError("invalid JSON body", 400);
  return v as Record<string, unknown>;
}

export function str(v: unknown, name: string, max = 200): string {
  if (typeof v !== "string" || !v || v.length > max) throw new ProgressError(`invalid ${name}`, 400);
  return v;
}

export async function handle(fn: () => unknown | Promise<unknown>) {
  try {
    return NextResponse.json(await fn());
  } catch (e) {
    if (e instanceof ProgressError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
  }
}
