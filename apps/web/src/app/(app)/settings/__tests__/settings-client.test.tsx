import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { problem } from "@/test/msw/problem";
import { server } from "@/test/msw/server";
import { SettingsClient } from "../settings-client";

const auth = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("next-auth/react", () => ({ signOut: auth.signOut }));

beforeEach(() => {
  auth.signOut.mockReset();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  server.events.removeAllListeners();
});

async function deleteAccount() {
  const user = userEvent.setup();
  renderWithProviders(
    <>
      <SettingsClient
        userName="Sam"
        userEmail="sam@example.com"
        emailVerified
        businessName="Hilltop Butchers"
        businessType="BUTCHER"
        timezone="Australia/Melbourne"
        region="AU-VIC"
      />
      <Toaster />
    </>,
  );
  await user.click(screen.getByRole("button", { name: "Delete" }));
}

describe("SettingsClient: delete account", () => {
  it("sends DELETE /api/account and signs the Vendor out after the 204", async () => {
    const methods: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (new URL(request.url).pathname === "/api/account") methods.push(request.method);
    });

    await deleteAccount();

    expect(await screen.findByText("Account deleted")).toBeInTheDocument();
    expect(methods).toEqual(["DELETE"]);
    expect(auth.signOut).toHaveBeenCalledWith({ callbackUrl: "/login" });
  });

  it("shows the API's message for the Demo account and keeps the Vendor signed in", async () => {
    server.use(
      http.delete("/api/account", () =>
        problem(422, "DEMO_ACCOUNT_PROTECTED", "The demo account can't be deleted."),
      ),
    );

    await deleteAccount();

    expect(await screen.findByText("The demo account can't be deleted.")).toBeInTheDocument();
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("does nothing when the Vendor cancels the confirmation", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => requests.push(request.url));

    await deleteAccount();

    expect(requests.filter((url) => url.includes("/api/account"))).toEqual([]);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
