import { test, expect, expectScreenshot } from "../fixtures";

test("the owner sees their Business and account settings", async ({ page, appearance }) => {
  await page.goto("/settings");

  await expect(page.getByRole("heading", { name: "Hilltop Butchers" })).toBeVisible();
  await expect(page.getByText("Melbourne", { exact: true })).toBeVisible();
  await expect(page.getByText("AU-VIC")).toBeVisible();

  await expectScreenshot(page, appearance, "settings");
});
