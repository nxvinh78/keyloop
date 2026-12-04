# Unified Document Viewer

Node.js, TypeScript, Express, and SQLite backend for Scenario D. It concurrently aggregates vehicle documents from simulated Sales and Service clients, normalizes their shape, and exposes partial-source failures as warnings.

## Requirements and setup

- Node.js 20 or newer
- npm

```sh
npm install
npm run build
npm test
npm start
```

The API listens on port `3000` by default. Set `PORT` to change it and `SQLITE_DB_PATH` to choose the SQLite database file (default: `data/keyloop.sqlite`). The `data/` directory is created automatically. For local development, run `npm run dev`.

## API

### `GET /api/v1/vehicles/:vin/documents`

VINs must contain exactly 17 uppercase letters or digits and must not contain `I`, `O`, or `Q`. Invalid VINs return HTTP 400 with `INVALID_VIN`; validation runs before client calls.

A successful response (including a partial result) has this shape:

```json
{
  "vin": "1HGCM82633A004352",
  "documents": [
    {
      "id": "service-inspection-2001",
      "source": "service",
      "title": "Annual inspection report",
      "type": "inspection",
      "createdAt": "2025-02-20T14:15:00.000Z",
      "url": "https://documents.example.test/service/inspection-2001"
    }
  ],
  "warnings": [],
  "cacheHit": false,
  "correlationId": "a-request-id"
}
```

Documents are sorted newest first. Each client has a 2000 ms timeout and runs concurrently with the other client. If one fails, HTTP 200 returns the available documents plus a source-specific warning (`CLIENT_TIMEOUT` or `CLIENT_ERROR`). If both fail, the API returns HTTP 502 (`UPSTREAM_FAILURE`). Complete results, including empty results, are cached in SQLite for 60 seconds; partial results are not cached. Each valid search is recorded in the audit log.

Scenario fixtures:

| VIN | Result |
| --- | --- |
| `1HGCM82633A004352` | Documents from Sales and Service |
| `5YJSA1E26HF000001` | Sales documents and a Service timeout warning |
| `WBA8E9G50GNU00000` | No documents |

### Other endpoints

- `GET /api/v1/audit-logs?limit=50` — newest-first audit entries; `limit` must be between 1 and 100. VINs are masked in stored and returned audit records.
- `GET /health` — process health and uptime.
- `GET /metrics` — Prometheus request, error, and duration metrics.
- `GET /docs` — Swagger UI and the OpenAPI contract.

Every response includes an `X-Correlation-ID` header. A valid caller-provided ID (1-128 alphanumeric characters or `.`, `_`, `:`, `-`) is propagated; otherwise, the API generates one.

## Tests and demo

`npm test` runs Jest and Supertest coverage for aggregation, validation, timeout degradation, sorting, audit persistence, and the empty-result scenario. Run `npm run build` for the TypeScript type check.

Start the API, then run:

```sh
./scripts/demo.sh
```

Set `BASE_URL` to target another local server, for example `BASE_URL=http://localhost:3001 ./scripts/demo.sh`.

## Architecture and design

See [SYSTEM_DESIGN.md](./SYSTEM_DESIGN.md) for the architecture, data flow, assumptions, observability strategy, and production-readiness considerations.

## AI Collaboration Narrative

Copilot was directed with the Scenario D acceptance criteria, including the required endpoints, fixed VIN scenarios, timeout and partial-failure semantics, persistence, tests, and documentation. The implementation separates HTTP setup, orchestration, clients, and SQLite access so each boundary can be reviewed. The generated work was checked against the requested behavior, the OpenAPI contract, and the automated Jest/Supertest suite; `npm install`, `npm test`, and `npm run build` were run as verification. Review should continue to check dependency updates, API semantics, and operational configuration before production use.
