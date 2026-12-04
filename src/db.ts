import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { AuditLog, AuditStatus, VehicleDocument } from "./types";

const CACHE_TTL_MS = 60_000;

export function createDatabase(
  filename = process.env.SQLITE_DB_PATH ?? path.resolve(process.cwd(), "data/keyloop.sqlite")
): Database.Database {
  if (filename !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
  }

  const database = new Database(filename);
  database.pragma("journal_mode = WAL");
  database.exec(`
    CREATE TABLE IF NOT EXISTS search_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vin_masked TEXT NOT NULL,
      requested_at TEXT NOT NULL,
      result_count INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('success', 'partial_failure', 'failure'))
    );

    CREATE TABLE IF NOT EXISTS vehicle_cache (
      vin TEXT PRIMARY KEY,
      documents_json TEXT NOT NULL,
      cached_at TEXT NOT NULL
    );
  `);
  return database;
}

export function recordSearch(
  database: Database.Database,
  input: { vin: string; resultCount: number; status: AuditStatus }
): void {
  const vinMasked = `${"*".repeat(input.vin.length - 4)}${input.vin.slice(-4)}`;
  database
    .prepare(
      `INSERT INTO search_audit_logs (vin_masked, requested_at, result_count, status)
       VALUES (?, ?, ?, ?)`
    )
    .run(vinMasked, new Date().toISOString(), input.resultCount, input.status);
}

export function listAuditLogs(database: Database.Database, limit: number): AuditLog[] {
  return database
    .prepare(
      `SELECT id, vin_masked AS vinMasked, requested_at AS requestedAt,
              result_count AS resultCount, status
       FROM search_audit_logs
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as AuditLog[];
}

export function getCachedDocuments(
  database: Database.Database,
  vin: string
): VehicleDocument[] | null {
  const row = database
    .prepare("SELECT documents_json AS documentsJson, cached_at AS cachedAt FROM vehicle_cache WHERE vin = ?")
    .get(vin) as { documentsJson: string; cachedAt: string } | undefined;

  if (!row || Date.now() - Date.parse(row.cachedAt) >= CACHE_TTL_MS) {
    return null;
  }

  return JSON.parse(row.documentsJson) as VehicleDocument[];
}

export function cacheDocuments(
  database: Database.Database,
  vin: string,
  documents: VehicleDocument[]
): void {
  database
    .prepare(
      `INSERT INTO vehicle_cache (vin, documents_json, cached_at)
       VALUES (?, ?, ?)
       ON CONFLICT(vin) DO UPDATE SET
         documents_json = excluded.documents_json,
         cached_at = excluded.cached_at`
    )
    .run(vin, JSON.stringify(documents), new Date().toISOString());
}
