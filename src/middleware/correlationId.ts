import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

const VALID_CORRELATION_ID = /^[A-Za-z0-9._:-]{1,128}$/;

export const correlationId: RequestHandler = (request, response, next) => {
  const suppliedId = request.get("X-Correlation-ID");
  const id = suppliedId && VALID_CORRELATION_ID.test(suppliedId) ? suppliedId : randomUUID();

  response.locals.correlationId = id;
  response.setHeader("X-Correlation-ID", id);
  next();
};
