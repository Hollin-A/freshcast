import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { problem } from "@/test/msw/problem";
import { server } from "@/test/msw/server";
import { OnboardingWizard } from "../onboarding-wizard";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  router.push.mockReset();
  router.refresh.mockReset();
});

afterEach(() => server.events.removeAllListeners());

/** Fills in the three steps up to "Log my first sale". */
async function completeWizard(productNames: string[]) {
  const user = userEvent.setup();
  renderWithProviders(
    <>
      <OnboardingWizard />
      <Toaster />
    </>,
  );
  await user.type(screen.getByLabelText("Business name"), "Hilltop Butchers");
  await user.click(screen.getByRole("button", { name: /Butcher/ }));
  await user.click(screen.getByRole("button", { name: "Continue" }));
  for (const [i, name] of productNames.entries()) {
    await user.type(screen.getByPlaceholderText(`Product ${i + 1}`), name);
  }
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await user.click(screen.getByRole("button", { name: "Log my first sale" }));
}

describe("OnboardingWizard", () => {
  it("creates the Business through POST /api/business and goes to the dashboard", async () => {
    const sent: unknown[] = [];
    server.events.on("request:start", async ({ request }) => {
      if (request.method === "POST") sent.push(await request.clone().json());
    });
    await completeWizard(["Lamb chops", "Beef mince"]);

    expect(await screen.findByText("You're all set!")).toBeInTheDocument();
    expect(router.push).toHaveBeenCalledWith("/dashboard");
    expect(sent).toEqual([
      expect.objectContaining({
        name: "Hilltop Butchers",
        type: "BUTCHER",
        products: [{ name: "Lamb chops" }, { name: "Beef mince" }],
      }),
    ]);
  });

  it("shows the API's field message for duplicate Product names", async () => {
    await completeWizard(["Lamb chops", "Lamb chops"]);

    expect(await screen.findByText("Product names must be different")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows the Problem Details' detail when the Vendor already has a Business", async () => {
    server.use(
      http.post("/api/business", () => problem(409, "CONFLICT", "You already have a business.")),
    );
    await completeWizard(["Lamb chops"]);

    expect(await screen.findByText("You already have a business.")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });
});
