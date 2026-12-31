import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { randomBytes, randomUUID } from "node:crypto";
import { createApp } from "../src/app/create-app.js";
import { createMemoryStore } from "../src/infrastructure/database/memory-store.js";
import { seedDemo } from "../src/app/seed.js";
import { createAccountManagement } from "../src/modules/users/users.service.js";
import { changed } from "../src/shared/values.js";
import sharp from "sharp";
describe("staff HTTP and session boundaries", () => {
  const store = createMemoryStore(),
    key = randomBytes(32),
    app = createApp(store, key);
  let adminToken = "",
    clerkToken = "",
    admin;
  beforeAll(async () => {
    await seedDemo(store);
    const a = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@stockroom.demo", password: "Stockroom2026!" });
    expect(a.status).toBe(200);
    adminToken = a.body.data.accessToken;
    admin = a.body.data.user;
    const c = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "clerk@stockroom.demo", password: "Stockroom2026!" });
    clerkToken = c.body.data.accessToken;
  });
  it("reports deferred state and requires authentication", async () => {
    const deferred = createApp();
    expect((await request(deferred).get("/health")).body.ready).toBe(false);
    expect(
      (await request(deferred).post("/api/v1/auth/login").send({})).status,
    ).toBe(503);
    expect((await request(app).get("/api/v1/workspace")).status).toBe(401);
  });
  it("labels demo data and omits costs and user credentials", async () => {
    expect(
      (await request(app).get("/api/v1/status")).body.data.sampleData,
    ).toBe(true);
    const r = await request(app)
      .get("/api/v1/workspace")
      .auth(clerkToken, { type: "bearer" });
    expect(r.status).toBe(200);
    const json = JSON.stringify(r.body);
    for (const key of [
      "passwordHash",
      "stockValueMinor",
      "valueAfterMinor",
      "costMinor",
    ])
      expect(json).not.toContain('"' + key + '"');
    expect(r.body.data.staff).toEqual([]);
    expect(r.body.data.parties.every((p) => p.kind === "customer")).toBe(true);
  });
  it("denies cross-origin writes and clerk access to manager reports", async () => {
    expect(
      (
        await request(app)
          .post("/api/v1/documents")
          .set("Origin", "https://untrusted.invalid")
          .auth(adminToken, { type: "bearer" })
          .send({})
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get("/api/v1/reports/valuation")
          .auth(clerkToken, { type: "bearer" })
      ).status,
    ).toBe(403);
  });
  it("requires mutation keys and rejects unknown balance fields", async () => {
    const payload = {
      data: {
        name: "Bad",
        sku: "BAD",
        salePriceMinor: 100,
        stockQuantity: 999,
      },
    };
    expect(
      (
        await request(app)
          .post("/api/v1/products")
          .auth(adminToken, { type: "bearer" })
          .set("Idempotency-Key", randomUUID())
          .send(payload)
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/api/v1/products")
          .auth(adminToken, { type: "bearer" })
          .send({ data: { name: "Test", sku: "GOOD", salePriceMinor: 100 } })
      ).status,
    ).toBe(400);
  });
  it("paginates resource endpoints with bounded input", async () => {
    const r = await request(app)
      .get("/api/v1/products?page=1&pageSize=2")
      .auth(adminToken, { type: "bearer" });
    expect(r.status).toBe(200);
    expect(r.body.data.items).toHaveLength(2);
    expect(r.body.data.total).toBe(6);
    expect(
      (
        await request(app)
          .get("/api/v1/products?pageSize=1000")
          .auth(adminToken, { type: "bearer" })
      ).status,
    ).toBe(400);
  });
  it("rotates refresh cookies, rejects reuse, and revokes the reused session", async () => {
    const agent = request.agent(app);
    const signed = await agent
      .post("/api/v1/auth/login")
      .send({ email: "manager@stockroom.demo", password: "Stockroom2026!" });
    const cookie = signed.headers["set-cookie"][0].split(";")[0];
    expect(signed.headers["set-cookie"][0]).toContain("HttpOnly");
    const refreshed = await agent.post("/api/v1/auth/refresh");
    expect(refreshed.status).toBe(200);
    expect(
      (await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie))
        .status,
    ).toBe(401);
    expect((await agent.post("/api/v1/auth/refresh")).status).toBe(401);
  });
  it("rejects an incorrect short password without a server error", async () => {
    expect(
      (
        await request(app)
          .post("/api/v1/auth/login")
          .send({ email: "admin@stockroom.demo", password: "wrong" })
      ).status,
    ).toBe(401);
  });
  it("protects the last administrator and invalidates credentials after role changes", async () => {
    const auth = createAccountManagement(store);
    await expect(
      auth.staff(
        admin,
        randomUUID(),
        {
          name: admin.name,
          email: admin.email,
          role: "clerk",
          status: "active",
        },
        admin.id,
        0,
      ),
    ).rejects.toThrow(/at least one/);
    const clerk = await store.transaction(async (tx) =>
      (await tx.list("users")).find((u) => u.role === "clerk"),
    );
    await store.transaction((tx) =>
      tx.put(
        "users",
        changed({
          ...clerk,
          status: "suspended",
          credentialVersion: randomUUID(),
        }),
      ),
    );
    expect(
      (
        await request(app)
          .get("/api/v1/workspace")
          .auth(clerkToken, { type: "bearer" })
      ).status,
    ).toBe(401);
  });
  it("does not persist plaintext passwords in retry fingerprints", async () => {
    const password = "PrivateExample2026!";
    await createAccountManagement(store).staff(admin, randomUUID(), {
      name: "New clerk",
      email: "new@example.com",
      role: "clerk",
      status: "active",
      password,
    });
    const keys = await store.transaction((tx) => tx.list("requests"));
    expect(JSON.stringify(keys)).not.toContain(password);
  });
  it("validates and serves product images only to authenticated staff", async () => {
    const products = await store.transaction((tx) => tx.list("products"));
    const bytes = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "#779955" },
    })
      .png()
      .toBuffer();
    const uploaded = await request(app)
      .post(`/api/v1/products/${products[0].id}/images`)
      .auth(adminToken, { type: "bearer" })
      .set("Content-Type", "image/png")
      .set("Idempotency-Key", randomUUID())
      .send(bytes);
    expect(uploaded.status).toBe(200);
    const id = uploaded.body.data.id;
    expect((await request(app).get("/api/v1/images/" + id)).status).toBe(401);
    const served = await request(app)
      .get("/api/v1/images/" + id)
      .auth(adminToken, { type: "bearer" });
    expect(served.status).toBe(200);
    expect(served.headers["content-type"]).toContain("image/webp");
    expect(served.body.length).toBeGreaterThan(0);
  });
});
