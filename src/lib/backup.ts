// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { z } from "zod";
import { getDb, TABLES, tx } from "./db";

const BACKUP_VERSION = 1;

const Row = z.record(z.union([z.string(), z.number(), z.null()]));
export const BackupSchema = z.object({
  app: z.literal("cyberforge"),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  tables: z.object(Object.fromEntries(TABLES.map((t) => [t, z.array(Row).max(200_000)])) as Record<(typeof TABLES)[number], z.ZodArray<typeof Row>>),
});
export type Backup = z.infer<typeof BackupSchema>;

/** Column whitelist per table so a crafted backup cannot inject unexpected columns. */
function columns(table: string): string[] {
  return (getDb().prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

export function exportBackup(): Backup {
  const d = getDb();
  const tables = Object.fromEntries(TABLES.map((t) => [t, d.prepare(`SELECT * FROM ${t}`).all()])) as Backup["tables"];
  return { app: "cyberforge", version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables };
}

export function importBackup(raw: unknown): { rows: number } {
  const parsed = BackupSchema.safeParse(raw);
  if (!parsed.success) throw new Error("Invalid backup file: " + parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
  let rows = 0;
  tx((d) => {
    for (const t of TABLES) {
      const cols = columns(t);
      d.exec(`DELETE FROM ${t}`);
      for (const row of parsed.data.tables[t]) {
        const keys = Object.keys(row).filter((k) => cols.includes(k));
        if (!keys.length) continue;
        d.prepare(`INSERT INTO ${t} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...keys.map((k) => row[k]));
        rows++;
      }
    }
  });
  return { rows };
}

/** Deletes all learning progress. Settings are kept unless `includeSettings`. */
export function resetProgress(includeSettings = false) {
  tx((d) => {
    for (const t of TABLES) if (t !== "settings" || includeSettings) d.exec(`DELETE FROM ${t}`);
    if (!includeSettings) d.exec("DELETE FROM settings WHERE key LIKE 'daily:%'");
  });
}
