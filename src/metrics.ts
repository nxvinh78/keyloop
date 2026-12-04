import { Counter, Histogram, Registry } from "prom-client";

export const metricsRegistry = new Registry();

export const requestCounter = new Counter({
  name: "http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "route", "status_code"],
  registers: [metricsRegistry]
});

export const requestErrorCounter = new Counter({
  name: "http_request_errors_total",
  help: "Total HTTP requests with 4xx or 5xx responses",
  labelNames: ["method", "route", "status_code"],
  registers: [metricsRegistry]
});

export const requestDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [metricsRegistry]
});
