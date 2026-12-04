import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/app";
import { createDatabase } from "../src/db";

describe("vehicle document aggregation API", () => {
  let app: Express;
  let database: ReturnType<typeof createDatabase>;

  beforeEach(() => {
    database = createDatabase(":memory:");
    app = createApp({ database });
  });

  afterEach(() => {
    database.close();
  });

  it("aggregates Sales and Service documents and caches complete results", async () => {
    const firstResponse = await request(app)
      .get("/api/v1/vehicles/1HGCM82633A004352/documents")
      .set("X-Correlation-ID", "test-correlation-01")
      .expect(200);

    expect(firstResponse.headers["x-correlation-id"]).toBe("test-correlation-01");
    expect(firstResponse.body.correlationId).toBe("test-correlation-01");
    expect(firstResponse.body.documents).toHaveLength(4);
    expect(new Set(firstResponse.body.documents.map((document: { source: string }) => document.source))).toEqual(
      new Set(["sales", "service"])
    );
    expect(firstResponse.body.warnings).toEqual([]);
    expect(firstResponse.body.cacheHit).toBe(false);

    const cachedResponse = await request(app)
      .get("/api/v1/vehicles/1HGCM82633A004352/documents")
      .expect(200);
    expect(cachedResponse.body.cacheHit).toBe(true);
    expect(cachedResponse.body.documents).toEqual(firstResponse.body.documents);
  });

  it("rejects malformed VINs with HTTP 400 before looking up documents", async () => {
    const response = await request(app)
      .get("/api/v1/vehicles/1HGCM82633A00435I/documents")
      .expect(400);

    expect(response.body.error.code).toBe("INVALID_VIN");
    expect(response.headers["x-correlation-id"]).toBeTruthy();
  });

  it("returns successful source documents with a warning when Service times out", async () => {
    const response = await request(app)
      .get("/api/v1/vehicles/5YJSA1E26HF000001/documents")
      .expect(200);

    expect(response.body.documents).toHaveLength(2);
    expect(response.body.documents.every((document: { source: string }) => document.source === "sales")).toBe(true);
    expect(response.body.warnings).toEqual([
      {
        source: "service",
        code: "CLIENT_TIMEOUT",
        message: "Service API request timed out after 2000 ms."
      }
    ]);
  });

  it("sorts normalized documents in descending chronological order", async () => {
    const response = await request(app)
      .get("/api/v1/vehicles/1HGCM82633A004352/documents")
      .expect(200);
    const dates = response.body.documents.map((document: { createdAt: string }) =>
      Date.parse(document.createdAt)
    );

    expect(dates).toEqual([...dates].sort((left: number, right: number) => right - left));
  });

  it("returns persisted audit logs with masked VINs", async () => {
    await request(app).get("/api/v1/vehicles/1HGCM82633A004352/documents").expect(200);

    const response = await request(app).get("/api/v1/audit-logs").expect(200);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0]).toMatchObject({
      vinMasked: "*************4352",
      resultCount: 4,
      status: "success"
    });
    expect(response.body.items[0].vinMasked).not.toContain("1HGCM82633A004352");
  });

  it("returns an empty result for the specified no-documents VIN", async () => {
    const response = await request(app)
      .get("/api/v1/vehicles/WBA8E9G50GNU00000/documents")
      .expect(200);

    expect(response.body.documents).toEqual([]);
    expect(response.body.warnings).toEqual([]);
  });
});
