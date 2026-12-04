# Project instructions

## Project goal

Build a Node.js, TypeScript, Express, and SQLite backend for Scenario D: Unified Document Viewer. The repository currently has no implementation or package configuration, so establish the project structure described below before extending it. Treat the scenario requirements as acceptance criteria; do not silently omit an endpoint or behavior.

## Architecture

- Keep application setup in `src/app.ts` and process startup in `src/index.ts`.
- Keep SQLite setup and persistence in `src/db.ts`. Use `better-sqlite3` for search audit logs and cached metadata; keep database operations out of HTTP handlers.
- Isolate Sales and Service API behavior in `src/clients/salesClient.ts` and `src/clients/serviceClient.ts`. Coordinate them in `src/services/aggregator.ts`.
- Implement request correlation in `src/middleware/correlationId.ts`; propagate and return `X-Correlation-ID`.
- Validate VINs as exactly 17 characters, excluding `I`, `O`, and `Q`, before making client calls.
- Fetch Sales and Service data concurrently with `Promise.allSettled`; enforce a 2000 ms timeout for each call. A single client failure must not discard successful results. Surface partial failures as warnings rather than disguising them as complete success.
- Normalize results to the shared `VehicleDocument` response shape and sort documents in descending chronological order.
- Preserve the specified scenarios: `5YJSA1E26HF000001` simulates a Service API timeout, `1HGCM82633A004352` returns documents from both clients, and `WBA8E9G50GNU00000` returns no documents.
- Provide `GET /api/v1/vehicles/:vin/documents`, `GET /api/v1/audit-logs`, `/health`, and Swagger UI at `/docs`.

## Quality and operations

- Add focused Jest and Supertest coverage in `tests/aggregator.test.ts` for the successful aggregation, invalid VIN rejection (HTTP 400), Service timeout partial failure, descending chronological order, and persisted audit logs.
- Keep API, response, and failure semantics explicit and consistent across the implementation and Swagger documentation.
- Use structured JSON logs, RED metrics (request rate, errors, and duration), and correlation IDs for observability. Avoid logging sensitive data such as full VINs unless the design explicitly requires it.
- Document design assumptions, architecture and data flow, technology choices, partial-failure behavior, production-readiness/observability, and GenAI design assistance in `SYSTEM_DESIGN.md`.
- Keep `README.md` aligned with setup, API usage, tests, and an AI Collaboration Narrative describing how Copilot's output was directed, reviewed, and verified.
- Make `scripts/demo.sh` executable and have it demonstrate the documented endpoints with cURL.
- Add or update tests for behavior changes. After implementation, run `npm install` and `npm test`; report failures accurately rather than claiming validation succeeded.
- Keep changes focused on the unified document viewer. Update directly related documentation when behavior or setup changes.
