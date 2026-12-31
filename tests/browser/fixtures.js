import { expect } from "@playwright/test";
export async function signIn(page, role = "admin") {
  await page.goto("/login");
  await page.getByRole("button", { name: `Use ${role} demo` }).click();
  await expect(
    page.getByRole("heading", {
      name: /Good morning|Good afternoon|Good evening/,
    }),
  ).toBeVisible();
}
export async function go(page, path) {
  await page.goto(path);
  await expect(page.getByText("Opening your stockroom…")).toHaveCount(0);
}
export async function issueSampleSale(page) {
  await go(page, "/sales");
  await page.getByRole("button", { name: "Sales order", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Product", { exact: true })
    .selectOption(
      await dialog
        .getByLabel("Product", { exact: true })
        .locator("option")
        .filter({ hasText: "NB-001" })
        .getAttribute("value"),
    );
  await dialog.getByLabel("Quantity", { exact: true }).fill("1");
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "View", exact: true }).first().click();
  await page.getByRole("button", { name: "Issue sale", exact: true }).click();
  await page.getByRole("button", { name: "Issue", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Print invoice" }),
  ).toBeVisible();
}
