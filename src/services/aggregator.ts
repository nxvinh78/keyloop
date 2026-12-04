import type Database from "better-sqlite3";
import * as salesClient from "../clients/salesClient";
import * as serviceClient from "../clients/serviceClient";
import { cacheDocuments, getCachedDocuments, recordSearch } from "../db";
import type { ClientWarning, DocumentSource, VehicleDocument, VehicleDocumentsResult } from "../types";

const CLIENT_TIMEOUT_MS = 2_000;

export class InvalidVinError extends Error {
  constructor() {
    super("VIN must be exactly 17 uppercase letters or digits and must not contain I, O, or Q.");
    this.name = "InvalidVinError";
  }
}

export class AllSourcesFailedError extends Error {
  constructor() {
    super("Sales and Service document sources are unavailable.");
    this.name = "AllSourcesFailedError";
  }
}

class ClientTimeoutError extends Error {
  constructor(source: DocumentSource) {
    super(`${source} request timed out after ${CLIENT_TIMEOUT_MS} ms`);
    this.name = "ClientTimeoutError";
  }
}

function isValidVin(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
}

function withTimeout<T>(
  source: DocumentSource,
  request: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  let timeout: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new ClientTimeoutError(source));
    }, CLIENT_TIMEOUT_MS);
  });

  return Promise.race([request(controller.signal), timeoutPromise]).finally(() => clearTimeout(timeout));
}

function warningForFailure(source: DocumentSource, reason: unknown): ClientWarning {
  if (reason instanceof ClientTimeoutError) {
    return {
      source,
      code: "CLIENT_TIMEOUT",
      message: `${source === "sales" ? "Sales" : "Service"} API request timed out after ${CLIENT_TIMEOUT_MS} ms.`
    };
  }

  return {
    source,
    code: "CLIENT_ERROR",
    message: `${source === "sales" ? "Sales" : "Service"} API request failed.`
  };
}

export async function getVehicleDocuments(
  database: Database.Database,
  vin: string
): Promise<VehicleDocumentsResult> {
  if (!isValidVin(vin)) {
    throw new InvalidVinError();
  }

  const cachedDocuments = getCachedDocuments(database, vin);
  if (cachedDocuments !== null) {
    recordSearch(database, { vin, resultCount: cachedDocuments.length, status: "success" });
    return { documents: cachedDocuments, warnings: [], cacheHit: true };
  }

  const [salesResult, serviceResult] = await Promise.allSettled([
    withTimeout("sales", (signal) => salesClient.getVehicleDocuments(vin, signal)),
    withTimeout("service", (signal) => serviceClient.getVehicleDocuments(vin, signal))
  ]);
  const results = [salesResult, serviceResult] as const;
  const sources: readonly DocumentSource[] = ["sales", "service"];
  const documents: VehicleDocument[] = [];
  const warnings: ClientWarning[] = [];

  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      documents.push(...result.value);
    } else {
      warnings.push(warningForFailure(sources[index], result.reason));
    }
  });

  documents.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));

  if (warnings.length === results.length) {
    recordSearch(database, { vin, resultCount: 0, status: "failure" });
    throw new AllSourcesFailedError();
  }

  if (warnings.length === 0) {
    cacheDocuments(database, vin, documents);
  }
  recordSearch(database, {
    vin,
    resultCount: documents.length,
    status: warnings.length === 0 ? "success" : "partial_failure"
  });

  return { documents, warnings, cacheHit: false };
}
