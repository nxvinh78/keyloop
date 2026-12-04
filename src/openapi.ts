export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Unified Document Viewer API",
    version: "1.0.0",
    description:
      "Aggregates vehicle documents from Sales and Service sources. A partial source failure returns available documents with warnings."
  },
  servers: [{ url: "/" }],
  paths: {
    "/api/v1/vehicles/{vin}/documents": {
      get: {
        summary: "Get a vehicle's documents",
        parameters: [
          {
            name: "vin",
            in: "path",
            required: true,
            description: "17 uppercase letters or digits, excluding I, O, and Q.",
            schema: { type: "string", pattern: "^[A-HJ-NPR-Z0-9]{17}$" }
          },
          {
            name: "X-Correlation-ID",
            in: "header",
            required: false,
            schema: { type: "string", maxLength: 128 }
          }
        ],
        responses: {
          "200": {
            description: "Documents were returned; warnings indicate any failed source.",
            headers: {
              "X-Correlation-ID": {
                schema: { type: "string" },
                description: "Request correlation identifier."
              }
            },
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["vin", "documents", "warnings", "cacheHit", "correlationId"],
                  properties: {
                    vin: { type: "string" },
                    documents: {
                      type: "array",
                      items: { $ref: "#/components/schemas/VehicleDocument" }
                    },
                    warnings: {
                      type: "array",
                      items: { $ref: "#/components/schemas/ClientWarning" }
                    },
                    cacheHit: { type: "boolean" },
                    correlationId: { type: "string" }
                  }
                }
              }
            }
          },
          "400": { $ref: "#/components/responses/BadRequest" },
          "502": { $ref: "#/components/responses/UpstreamFailure" }
        }
      }
    },
    "/api/v1/audit-logs": {
      get: {
        summary: "List recent document search audit logs",
        parameters: [
          {
            name: "limit",
            in: "query",
            required: false,
            schema: { type: "integer", minimum: 1, maximum: 100, default: 50 }
          }
        ],
        responses: {
          "200": {
            description: "Audit entries in newest-first order. VINs are masked.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["items"],
                  properties: {
                    items: { type: "array", items: { $ref: "#/components/schemas/AuditLog" } }
                  }
                }
              }
            }
          },
          "400": { $ref: "#/components/responses/BadRequest" }
        }
      }
    },
    "/health": {
      get: {
        summary: "Check process health",
        responses: {
          "200": {
            description: "The API process is responsive.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", enum: ["ok"] },
                    uptimeSeconds: { type: "number" },
                    timestamp: { type: "string", format: "date-time" }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/metrics": {
      get: {
        summary: "Expose Prometheus RED metrics",
        responses: { "200": { description: "Prometheus metrics text." } }
      }
    }
  },
  components: {
    schemas: {
      VehicleDocument: {
        type: "object",
        required: ["id", "source", "title", "type", "createdAt", "url"],
        properties: {
          id: { type: "string" },
          source: { type: "string", enum: ["sales", "service"] },
          title: { type: "string" },
          type: { type: "string" },
          createdAt: { type: "string", format: "date-time" },
          url: { type: "string", format: "uri" }
        }
      },
      ClientWarning: {
        type: "object",
        required: ["source", "code", "message"],
        properties: {
          source: { type: "string", enum: ["sales", "service"] },
          code: { type: "string", enum: ["CLIENT_TIMEOUT", "CLIENT_ERROR"] },
          message: { type: "string" }
        }
      },
      AuditLog: {
        type: "object",
        required: ["id", "vinMasked", "requestedAt", "resultCount", "status"],
        properties: {
          id: { type: "integer" },
          vinMasked: { type: "string" },
          requestedAt: { type: "string", format: "date-time" },
          resultCount: { type: "integer" },
          status: { type: "string", enum: ["success", "partial_failure", "failure"] }
        }
      },
      Error: {
        type: "object",
        required: ["error", "correlationId"],
        properties: {
          error: {
            type: "object",
            required: ["code", "message"],
            properties: { code: { type: "string" }, message: { type: "string" } }
          },
          correlationId: { type: "string" }
        }
      }
    },
    responses: {
      BadRequest: {
        description: "The request contains an invalid VIN or query parameter.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } }
      },
      UpstreamFailure: {
        description: "Both document sources failed.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } }
      }
    }
  }
};
