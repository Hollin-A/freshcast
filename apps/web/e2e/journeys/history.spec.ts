import { test, expect, expectScreenshot } from "../fixtures";

test("the owner reviews their past sales logs", async ({ page, appearance }) => {
  await page.goto("/sales/history");

  // Scoped to <main>: while Next.js streams the page in, the page can
  // briefly exist twice, once in a hidden holder outside <main>.
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Your history" })).toBeVisible();
  await expect(main.getByText("Lamb chops").first()).toBeVisible();

  await expectScreenshot(page, appearance, "history");
});
