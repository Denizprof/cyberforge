// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";

/**
 * Local SQLite persistence using Node's built-in `node:sqlite` (no native addon to compile).
 * Loaded through process.getBuiltinModule so bundlers never try to resolve it.
 */
const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

export type DB = DatabaseSyncType;

export function dataDir(): string {
  return process.env.CYBERFORGE_DATA_DIR ?? path.join(process.cwd(), "data");
}

const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS quest_progress (
     quest_id TEXT PRIMARY KEY,
     status TEXT NOT NULL CHECK (status IN ('started','completed')),
     started_at INTEGER NOT NULL,
     completed_at INTEGER,
     last_opened_at INTEGER NOT NULL,
     time_spent_sec INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE IF NOT EXISTS question_progress (
     quest_id TEXT NOT NULL,
     question_id TEXT NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0,
     correct INTEGER NOT NULL DEFAULT 0,
     hints_used INTEGER NOT NULL DEFAULT 0,
     revealed INTEGER NOT NULL DEFAULT 0,
     last_answer TEXT,
     solved_at INTEGER,
     PRIMARY KEY (quest_id, question_id)
   );
   CREATE TABLE IF NOT EXISTS xp_events (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     quest_id TEXT NOT NULL,
     ref TEXT NOT NULL,
     amount INTEGER NOT NULL,
     reason TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     UNIQUE (quest_id, ref, reason)
   );
   CREATE TABLE IF NOT EXISTS activity (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     kind TEXT NOT NULL,
     quest_id TEXT,
     detail TEXT,
     created_at INTEGER NOT NULL
   );
   CREATE INDEX IF NOT EXISTS activity_created ON activity(created_at);
   CREATE TABLE IF NOT EXISTS bookmarks (quest_id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS lab_sessions (quest_id TEXT PRIMARY KEY, state TEXT NOT NULL, updated_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS achievements (id TEXT PRIMARY KEY, unlocked_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, quest_id TEXT, message TEXT NOT NULL, created_at INTEGER NOT NULL);`,
];

let db: DB | null = null;
let openedFor: string | null = null;

export function getDb(): DB {
  const dir = dataDir();
  if (db && openedFor === dir) return db;
  fs.mkdirSync(dir, { recursive: true });
  db = new DatabaseSync(path.join(dir, "cyberforge.db"));
  openedFor = dir;
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  db.exec("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)");
  const row = db.prepare("SELECT version FROM schema_version").get() as { version: number } | undefined;
  let version = row?.version ?? 0;
  if (!row) db.prepare("INSERT INTO schema_version (version) VALUES (0)").run();
  while (version < MIGRATIONS.length) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[version]);
      version++;
      db.prepare("UPDATE schema_version SET version = ?").run(version);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return db;
}

/** Test helper: close and forget the current connection. */
export function closeDb() {
  db?.close();
  db = null;
  openedFor = null;
}

export function tx<T>(fn: (d: DB) => T): T {
  const d = getDb();
  d.exec("BEGIN IMMEDIATE");
  try {
    const r = fn(d);
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

export const TABLES = ["settings", "quest_progress", "question_progress", "xp_events", "activity", "bookmarks", "lab_sessions", "achievements", "reports"] as const;
