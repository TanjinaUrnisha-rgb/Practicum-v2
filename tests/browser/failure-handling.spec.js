import { test, expect } from "@playwright/test";
import { go, signIn } from "./fixtures";
test("switching import type discards a late product preview", async ({
  page,
}) => {
  await signIn(page);
  await go(page, "/settings");
  let releasePreview;
  const pending = new Promise((resolve) => {
    releasePreview = resolve;
  });
  await page.route("**/api/v1/imports/products/preview", async (route) => {
    await pending;
    await route.fulfill({
      json: { data: [{ row: 1, data: { sku: "OLD-PREVIEW" }, errors: [] }] },
    });
  });
  const started = page.waitForRequest("**/api/v1/imports/products/preview");
  await page.getByLabel("CSV file").setInputFiles({
    name: "old.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name,sku,salePrice\nOld preview,OLD-PREVIEW,12.50"),
  });
  await started;
  await expect(page.getByRole("status")).toContainText("Checking import rows");
  await page.getByLabel("Import type").selectOption("opening");
  const completed = page.waitForResponse("**/api/v1/imports/products/preview");
  releasePreview();
  await completed;
  await expect(page.getByRole("table", { name: "Import preview" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: /Commit/ })).toHaveCount(0);
  await expect(page.getByLabel("Import type")).toHaveValue("opening");
});
test("logout failure keeps the current workspace visible", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/v1/auth/logout", (route) =>
    route.fulfill({
      status: 500,
      json: { error: { message: "Logout temporarily unavailable" } },
    }),
  );
  if (test.info().project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
  }
  await page.getByRole("button", { name: /Sign out/i }).click();
  await expect(page.getByRole("status")).toContainText(
    "Logout temporarily unavailable",
  );
  await expect(
    page.getByRole("heading", {
      name: /Good morning|Good afternoon|Good evening/,
    }),
  ).toBeVisible();
});
test("workspace refresh ignores an older response that finishes last", async ({
  page,
}) => {
  await signIn(page);
  // Mount the real provider with a tiny consumer to trigger concurrent refreshes.
  await page.evaluate(async () => {
    const reactPath = "/node_modules/.vite/deps/react.js";
    const domPath = "/node_modules/.vite/deps/react-dom_client.js";
    const providerPath = "/src/app/workspace-provider.jsx";
    const clientPath = "/src/shared/http/client.js";
    const [
      { default: React },
      { default: ReactDOM },
      { WorkspaceProvider, useApp },
      client,
    ] = await Promise.all([
      import(reactPath),
      import(domPath),
      import(providerPath),
      import(clientPath),
    ]);
    const user = await client.login("admin@stockroom.demo", "Stockroom2026!");
    const container = document.createElement("div");
    document.body.append(container);
    function Probe() {
      const { data, refresh } = useApp();
      return React.createElement(
        "section",
        null,
        React.createElement(
          "button",
          {
            onClick: () => {
              void refresh();
            },
          },
          "Probe refresh",
        ),
        React.createElement(
          "output",
          { "data-testid": "probe-name" },
          data.settings.name,
        ),
      );
    }
    ReactDOM.createRoot(container).render(
      React.createElement(
        WorkspaceProvider,
        { user },
        React.createElement(Probe),
      ),
    );
  });
  await expect(
    page.getByRole("button", { name: "Probe refresh" }),
  ).toBeVisible();
  let releaseOlder;
  const older = new Promise((resolve) => {
    releaseOlder = resolve;
  });
  let count = 0;
  await page.route("**/api/v1/workspace", async (route) => {
    const sequence = ++count;
    const response = await route.fetch();
    const body = await response.json();
    body.data.settings.name =
      sequence === 1 ? "Older workspace" : "Latest workspace";
    if (sequence === 1) await older;
    await route.fulfill({ response, json: body });
  });
  const firstStarted = page.waitForRequest("**/api/v1/workspace");
  await page.getByRole("button", { name: "Probe refresh" }).click();
  await firstStarted;
  await page.getByRole("button", { name: "Probe refresh" }).click();
  await expect(page.getByTestId("probe-name")).toHaveText("Latest workspace");
  const olderCompleted = page.waitForResponse("**/api/v1/workspace");
  releaseOlder();
  await olderCompleted;
  await expect(page.getByTestId("probe-name")).toHaveText("Latest workspace");
});
