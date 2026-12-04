import type { RequestHandler } from "express";
import { requestCounter, requestDuration, requestErrorCounter } from "../metrics";

export const observeRequests: RequestHandler = (request, response, next) => {
  const startedAt = process.hrtime.bigint();

  response.on("finish", () => {
    const elapsedSeconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
    const routePath = request.route?.path;
    const route = routePath ? `${request.baseUrl}${routePath}` : "unmatched";
    const labels = {
      method: request.method,
      route,
      status_code: String(response.statusCode)
    };

    requestCounter.inc(labels);
    requestDuration.observe(labels, elapsedSeconds);
    if (response.statusCode >= 400) {
      requestErrorCounter.inc(labels);
    }

    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: response.statusCode >= 500 ? "error" : "info",
        event: "http_request_completed",
        correlationId: response.locals.correlationId,
        method: request.method,
        route,
        statusCode: response.statusCode,
        durationMs: Math.round(elapsedSeconds * 1_000)
      })
    );
  });
  next();
};
