import { test, expect, expectScreenshot } from "../fixtures";

test("the owner sees today's status and their top products", async ({ page, appearance }) => {
  await page.goto("/dashboard");

  // Scoped to <main>: while Next.js streams the page in, the page can
  // briefly exist twice, once in a hidden holder outside <main>.
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Hilltop Butchers" })).toBeVisible();
  await expect(main.getByText(/Today · /).first()).toBeVisible();
  await expect(main.getByText("Lamb chops").first()).toBeVisible();

  await expectScreenshot(page, appearance, "dashboard");
});
