import { test, expect } from "@playwright/test";
import { go, issueSampleSale, signIn } from "./fixtures";
test("workspace, product filters and responsive layout", async ({
  page,
}, info) => {
  await signIn(page);
  await expect(
    page.getByText("Sample-data demonstration", { exact: false }),
  ).toBeVisible();
  if (process.env.STOCKROOM_CAPTURE_SCREENSHOTS === "1")
    await page.screenshot({
      path: info.outputPath("overview.png"),
      fullPage: true,
    });
  await go(page, "/products");
  await expect(
    page.getByRole("heading", { name: "Products", exact: true }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Search products" }).fill("Linen");
  await expect(
    page.getByRole("button", { name: /Linen notebook NB-001/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Ceramic desk cup CUP-002/ }),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  if (process.env.STOCKROOM_CAPTURE_SCREENSHOTS === "1")
    await page.screenshot({
      path: info.outputPath("products.png"),
      fullPage: true,
    });
});
test("draft sale, issue confirmation, invoice and payment", async ({
  page,
}) => {
  await signIn(page);
  await issueSampleSale(page);
  let dialog = page.getByRole("dialog");
  const printWindow = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Print invoice" }).click();
  const invoicePage = await printWindow;
  await expect(
    invoicePage.getByRole("heading", { name: "Invoice", exact: true }),
  ).toBeVisible();
  await invoicePage.close();
  await page.getByRole("button", { name: "Record payment" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await go(page, "/payments");
  await page.getByRole("button", { name: "View", exact: true }).first().click();
  await page
    .getByRole("button", { name: "Post document", exact: true })
    .click();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByText("posted", { exact: true }),
  ).toBeVisible();
});
test("purchase receipt and linked reversal", async ({ page }) => {
  await signIn(page);
  await go(page, "/purchasing");
  await page.getByRole("button", { name: "View", exact: true }).first().click();
  await page.getByRole("button", { name: "Receive delivery" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Quantity", { exact: true }).first().fill("2");
  await dialog.getByLabel("Quantity", { exact: true }).nth(1).fill("1");
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await go(page, "/receipts");
  await page.getByRole("button", { name: "View", exact: true }).first().click();
  await page
    .getByRole("button", { name: "Post document", exact: true })
    .click();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByText("posted", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reverse", exact: true }).click();
  await page
    .getByRole("button", { name: "Reverse", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("dialog").getByText("reversed", { exact: true }),
  ).toBeVisible();
});
test("clerk workspace omits manager navigation and protects direct report route", async ({
  page,
}) => {
  await signIn(page, "clerk");
  await expect(
    page.getByRole("link", { name: "Reports & insights" }),
  ).toHaveCount(0);
  await go(page, "/reports");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  await go(page, "/products");
  await expect(page.getByRole("button", { name: "New product" })).toHaveCount(
    0,
  );
});
test("settings imports preview and report export", async ({ page }) => {
  await signIn(page);
  await go(page, "/settings");
  await page.getByLabel("CSV file").setInputFiles({
    name: "products.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "name,sku,salePrice,barcode,baseUnit,reorderPoint,targetStock,categoryId,preferredSupplierId\nImported sample,BROWSER-" +
        Date.now() +
        ",25.50,,piece,0,0,,",
    ),
  });
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Commit 1 rows" }).click();
  await expect(page.getByRole("status")).toContainText("imported successfully");
  await go(page, "/reports");
  await expect(
    page.getByRole("table", { name: "Inventory business report" }),
  ).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export current report" }).click();
  expect((await downloaded).suggestedFilename()).toBe("stock.csv");
});
test("customer return and reviewed stock count", async ({ page }) => {
  await signIn(page);
  await issueSampleSale(page);
  await page.getByRole("button", { name: "Create return" }).click();
  let dialog = page.getByRole("dialog");
  const originalLine = dialog.getByLabel("Original line");
  await originalLine.selectOption(
    await originalLine.locator("option").nth(1).getAttribute("value"),
  );
  await dialog
    .getByLabel("Reason / notes (required)")
    .fill("Sample customer return");
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await go(page, "/returns");
  await page.getByRole("button", { name: "View", exact: true }).first().click();
  await page.getByRole("button", { name: "Post document" }).click();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByText("posted", { exact: true }),
  ).toBeVisible();
  await go(page, "/counts");
  await page.getByRole("button", { name: "Stock count", exact: true }).click();
  dialog = page.getByRole("dialog");
  const select = dialog.getByLabel("Product", { exact: true }),
    option = select.locator("option").filter({ hasText: "NB-001" }),
    text = await option.textContent(),
    available = Number(text?.match(/\((\d+) available\)/)?.[1] ?? 1);
  await select.selectOption(await option.getAttribute("value"));
  await dialog
    .getByLabel("Counted qty")
    .fill(String(Math.max(0, available - 1)));
  await dialog
    .getByLabel("Reason / notes (required)")
    .fill("Reviewed sample physical count");
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await page.getByRole("button", { name: "View", exact: true }).first().click();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await page
    .getByRole("button", { name: "Submit", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("dialog").getByText("submitted", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Post document" }).click();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByText("posted", { exact: true }),
  ).toBeVisible();
});
