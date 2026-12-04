# Unified Document Viewer: System Design

## Overview

The Unified Document Viewer is an HTTP backend that combines vehicle documents from Sales and Service data sources. It exposes a versioned Express API, validates vehicle identification numbers (VINs), normalizes and sorts results, persists search audit records and complete-result cache entries in SQLite, and reports source-level failures without discarding successful data.

The current Sales and Service clients are deterministic adapters that model the scenario fixtures. They define the seams where production integrations can be added without moving upstream behavior into HTTP handlers.

## Assumptions

- **Backend service layer:** Express is the HTTP boundary; a dedicated aggregator coordinates Sales and Service clients. This keeps validation, concurrent calls, normalization, sorting, and partial-failure decisions separate from transport concerns.
- **Persistence:** `better-sqlite3` stores search audit records and short-lived cached document metadata. The cache TTL is 60 seconds. Complete results (including a successful empty result) are cacheable; partial results are not. Audit entries retain only a masked VIN to reduce sensitive-data exposure.
- **Graceful degradation:** Each source call has a 2000 ms timeout. If one source succeeds, return its documents with HTTP 200 and a warning describing the failed source. If both sources fail, return HTTP 502 rather than presenting an empty result as success.
- **VIN policy:** Accept exactly 17 uppercase alphanumeric characters, excluding `I`, `O`, and `Q`. Reject invalid VINs before source calls or audit persistence.
- **Fixture behavior:** `1HGCM82633A004352` returns both Sales and Service documents; `5YJSA1E26HF000001` returns Sales documents and times out at Service; `WBA8E9G50GNU00000` returns a successful empty result.
- **Document contract:** `VehicleDocument` has `id`, `source`, `title`, `type`, ISO-8601 `createdAt`, and `url`. Aggregated documents sort by `createdAt` descending.

## Architecture

```mermaid
flowchart LR
    Caller[Client] -->|HTTP + optional X-Correlation-ID| Correlation[Correlation ID middleware]
    Correlation --> Observability[Request logging and RED metrics]
    Observability --> App[Express app and routes]
    App -->|VIN validation| Aggregator[Document aggregator]
    Aggregator -->|Cache lookup / audit write| DB[(SQLite)]
    Aggregator -->|Promise.allSettled, 2000 ms timeout| Sales[Sales client]
    Aggregator -->|Promise.allSettled, 2000 ms timeout| Service[Service client]
    Sales --> Aggregator
    Service --> Aggregator
    Aggregator -->|normalized, sorted documents + warnings| App
    App -->|JSON + X-Correlation-ID| Caller
    App -->|Swagger UI| Docs[OpenAPI documentation]
    App -->|Prometheus exposition| Metrics[ /metrics ]
```

## Component roles

| Component | Responsibility |
| --- | --- |
| `src/index.ts` | Opens SQLite, starts the HTTP server, and closes resources during shutdown. |
| `src/app.ts` | Configures Express, routes, Swagger UI, and centralized error responses. |
| `src/db.ts` | Initializes SQLite and exposes prepared persistence operations for cache and audit records. |
| `src/clients/salesClient.ts` | Encapsulates the Sales source adapter and fixture data. |
| `src/clients/serviceClient.ts` | Encapsulates the Service source adapter and timeout fixture. |
| `src/services/aggregator.ts` | Validates VINs; checks cache; calls both clients concurrently with timeouts; normalizes, sorts, audits, caches, and handles partial failures. |
| `src/services/auditService.ts` | Validates audit query options and reads recent audit entries. |
| `src/middleware/correlationId.ts` | Validates or generates a request ID and returns it in `X-Correlation-ID`. |
| `src/middleware/observability.ts`, `src/metrics.ts` | Emit structured request logs and expose request, error, and duration metrics. |
| `src/openapi.ts` | Defines the OpenAPI contract displayed at `/docs`. |

## End-to-end data flow

1. The correlation middleware accepts a safe caller-provided `X-Correlation-ID` or generates a UUID, then sets it on the response.
2. Observability middleware starts timing the request and later records method, route template, status, duration, and correlation ID. It does not log the raw URL or VIN.
3. The vehicle route invokes the aggregator. Invalid VINs fail before database audit or client calls and return HTTP 400.
4. The aggregator checks for a non-expired complete cached result. On a hit, it records the search and returns cached documents.
5. On a cache miss, the Sales and Service clients run concurrently through `Promise.allSettled`. Independent 2000 ms timeouts prevent one source from blocking the other.
6. Successful source records are normalized to `VehicleDocument` and sorted newest first. Failed sources become warnings. Complete results are cached; partial results are not.
7. Valid searches are stored with a masked VIN, timestamp, result count, and outcome. The response includes documents, warnings, cache status, and correlation ID.
8. The audit route returns masked entries newest first. Health, metrics, and Swagger UI are exposed independently.

## API and failure semantics

- `GET /api/v1/vehicles/:vin/documents`: HTTP 200 for complete, empty, or partial results; partial source failures appear in `warnings`. HTTP 400 for an invalid VIN. HTTP 502 if both sources fail.
- `GET /api/v1/audit-logs?limit=50`: newest-first audit entries; limit range is 1-100 and invalid values return HTTP 400. VINs are masked.
- `GET /health`: process responsiveness and uptime.
- `GET /metrics`: Prometheus-compatible request count, error count, and duration histogram.
- `GET /docs`: Swagger UI for the documented API.
- All responses include `X-Correlation-ID`. Errors use `{ "error": { "code": "...", "message": "..." }, "correlationId": "..." }`.

## Technology choices

- **Node.js and TypeScript** provide an asynchronous runtime for concurrent upstream calls and compile-time contracts for normalized documents and errors.
- **Express** is a small, established HTTP framework with middleware support for correlation, metrics, and centralized error handling.
- **SQLite with `better-sqlite3`** provides transactional, local persistence for this single-service scenario without requiring a separately operated database server. Its synchronous API is used only in short service/repository operations, not in route logic.
- **Jest and Supertest** verify HTTP behavior and persistence without starting a separate server or requiring an external database.
- **Swagger UI / OpenAPI** make request, response, and failure contracts discoverable at runtime.
- **Prometheus metrics and JSON logs** provide portable operational signals without coupling the API to a specific monitoring vendor.

## Observability and production readiness

- **Structured JSON logs:** each completed HTTP request records timestamp, level, event, correlation ID, method, route template, status, and duration. Raw VINs and request URLs are not logged. Unexpected errors are logged by error name without returning internal details to clients.
- **RED metrics:** `/metrics` exposes a request counter, error counter for 4xx/5xx responses, and duration histogram with useful latency buckets. Route templates are labels, not raw paths.
- **Correlation:** an accepted or generated `X-Correlation-ID` is returned on responses and included in request logs to connect client and server activity.
- **Failure handling:** client timeouts and failures are explicit warnings; complete upstream failure has its own 502 contract. Invalid inputs and unexpected server errors have distinct error codes.
- **Operational follow-up before production:** replace deterministic fixtures with authenticated, configured upstream clients; add retry/circuit-breaker policy only with source-specific semantics; secure document URLs; establish cache invalidation and retention; configure SQLite backups and migration procedures; add deployment-specific readiness checks, alert thresholds, log collection, and access controls. Validate VIN privacy, audit retention, and data-protection requirements with stakeholders.

## GenAI design assistance

GenAI assistance was directed by the Scenario D acceptance criteria and used to shape the initial architecture, API contracts, test cases, and documentation. The design keeps generated recommendations reviewable by making boundaries explicit: clients are isolated, database access is centralized, and failure behavior is represented in typed response structures and tests. Generated code and documentation must be reviewed against the requirements and verified with `npm test` and `npm run build`; assistance does not replace human review or production security assessment.
