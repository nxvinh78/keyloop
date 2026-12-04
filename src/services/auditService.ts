import type Database from "better-sqlite3";
import { listAuditLogs } from "../db";
import type { AuditLog } from "../types";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export class InvalidAuditLimitError extends Error {
  constructor() {
    super(`limit must be an integer between 1 and ${MAX_LIMIT}.`);
    this.name = "InvalidAuditLimitError";
  }
}

export function getRecentAuditLogs(database: Database.Database, rawLimit?: string): AuditLog[] {
  let limit = DEFAULT_LIMIT;
  if (rawLimit !== undefined) {
    if (!/^[0-9]+$/.test(rawLimit)) {
      throw new InvalidAuditLimitError();
    }
    limit = Number(rawLimit);
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new InvalidAuditLimitError();
  }
  return listAuditLogs(database, limit);
}
