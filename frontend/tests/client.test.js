import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, login, logout } from "../src/shared/http/client";
const fetchMock = vi.fn();
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
beforeEach(async () => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValueOnce(
    json({ data: { user: { id: "admin" }, accessToken: "active-token" } }),
  );
  await login("admin@example.com", "example");
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});
it("keeps the local session and reports an HTTP logout failure", async () => {
  fetchMock.mockResolvedValueOnce(
    json({ error: { message: "Logout unavailable" } }, 500),
  );
  await expect(logout()).rejects.toThrow("Logout unavailable");
  fetchMock.mockResolvedValueOnce(json({ data: [] }));
  await api("/products");
  expect(
    new Headers(fetchMock.mock.lastCall?.[1]?.headers).get("Authorization"),
  ).toBe("Bearer active-token");
});
it("keeps the local session after a logout transport failure", async () => {
  fetchMock.mockRejectedValueOnce(new Error("Network unavailable"));
  await expect(logout()).rejects.toThrow("Network unavailable");
  fetchMock.mockResolvedValueOnce(json({ data: [] }));
  await api("/products");
  expect(
    new Headers(fetchMock.mock.lastCall?.[1]?.headers).get("Authorization"),
  ).toBe("Bearer active-token");
});
it("clears the local session after a successful logout", async () => {
  fetchMock.mockResolvedValueOnce(json({ data: { ok: true } }));
  await logout();
  fetchMock.mockResolvedValueOnce(json({ data: [] }));
  await api("/products");
  expect(
    new Headers(fetchMock.mock.lastCall?.[1]?.headers).has("Authorization"),
  ).toBe(false);
});
it("sends image uploads through the same API client with their retry key", async () => {
  const bytes = new Blob(["sample"], { type: "image/png" });
  fetchMock.mockResolvedValueOnce(json({ data: { id: "image" } }));
  await api("/products/p/images", "POST", bytes, "upload-key");
  const options = fetchMock.mock.lastCall?.[1];
  expect(options?.body).toBe(bytes);
  expect(new Headers(options?.headers).get("Idempotency-Key")).toBe(
    "upload-key",
  );
  expect(new Headers(options?.headers).get("Content-Type")).toBe("image/png");
});
