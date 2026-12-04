import express, { type ErrorRequestHandler, type Express, type Request, type Response } from "express";
import swaggerUi from "swagger-ui-express";
import type Database from "better-sqlite3";
import { getVehicleDocuments, AllSourcesFailedError, InvalidVinError } from "./services/aggregator";
import { getRecentAuditLogs, InvalidAuditLimitError } from "./services/auditService";
import { metricsRegistry } from "./metrics";
import { correlationId } from "./middleware/correlationId";
import { observeRequests } from "./middleware/observability";
import { openApiDocument } from "./openapi";

interface AppOptions {
  database: Database.Database;
}

type AsyncRoute = (request: Request, response: Response) => Promise<void>;

function asyncRoute(handler: AsyncRoute): express.RequestHandler {
  return (request, response, next) => {
    void handler(request, response).catch(next);
  };
}

export function createApp({ database }: AppOptions): Express {
  const app = express();
  app.use(correlationId);
  app.use(observeRequests);
  app.use(express.json());

  app.get("/health", (_request, response) => {
    response.json({
      status: "ok",
      uptimeSeconds: process.uptime(),
      timestamp: new Date().toISOString()
    });
  });

  app.get(
    "/metrics",
    asyncRoute(async (_request, response) => {
      response.setHeader("Content-Type", metricsRegistry.contentType);
      response.send(await metricsRegistry.metrics());
    })
  );

  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.get(
    "/api/v1/vehicles/:vin/documents",
    asyncRoute(async (request, response) => {
      const result = await getVehicleDocuments(database, request.params.vin);
      response.json({
        vin: request.params.vin,
        ...result,
        correlationId: response.locals.correlationId
      });
    })
  );

  app.get(
    "/api/v1/audit-logs",
    asyncRoute(async (request, response) => {
      const items = getRecentAuditLogs(database, request.query.limit as string | undefined);
      response.json({ items });
    })
  );

  app.use((_request, response) => {
    response.status(404).json({
      error: { code: "NOT_FOUND", message: "The requested endpoint does not exist." },
      correlationId: response.locals.correlationId
    });
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof InvalidVinError || error instanceof InvalidAuditLimitError) {
      const code = error instanceof InvalidVinError ? "INVALID_VIN" : "INVALID_LIMIT";
      response.status(400).json({
        error: { code, message: error.message },
        correlationId: response.locals.correlationId
      });
      return;
    }

    if (error instanceof AllSourcesFailedError) {
      response.status(502).json({
        error: { code: "UPSTREAM_FAILURE", message: error.message },
        correlationId: response.locals.correlationId
      });
      return;
    }

    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "error",
        event: "request_failed",
        correlationId: response.locals.correlationId,
        errorName: error instanceof Error ? error.name : "UnknownError"
      })
    );
    response.status(500).json({
      error: { code: "INTERNAL_ERROR", message: "An unexpected server error occurred." },
      correlationId: response.locals.correlationId
    });
  };
  app.use(errorHandler);

  return app;
}
