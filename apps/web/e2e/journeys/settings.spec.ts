import { test, expect, expectScreenshot } from "../fixtures";

test("the owner sees their Business and account settings", async ({ page, appearance }) => {
  await page.goto("/settings");

  // Scoped to <main>: while Next.js streams the page in, the settings can
  // briefly exist twice, once in a hidden holder outside <main>.
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Hilltop Butchers" })).toBeVisible();
  await expect(main.getByText("Melbourne", { exact: true })).toBeVisible();
  await expect(main.getByText("AU-VIC")).toBeVisible();

  await expectScreenshot(page, appearance, "settings");
});
