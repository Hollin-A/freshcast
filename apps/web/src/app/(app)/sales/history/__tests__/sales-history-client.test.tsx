import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { Toaster } from "sonner";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/render";
import { fixtureDate } from "@/test/msw/fixtures/types";
import { problem } from "@/test/msw/problem";
import { server } from "@/test/msw/server";
import { SalesHistoryClient } from "../sales-history-client";

afterEach(() => {
  server.events.removeAllListeners();
});

function renderHistory() {
  renderWithProviders(
    <>
      <SalesHistoryClient />
      <Toaster />
    </>,
  );
}

const todayEntry = `entry_${fixtureDate(0)}`;

describe("SalesHistoryClient", () => {
  it("lists the API's page of Sales entries, grouped by date", async () => {
    renderHistory();

    // The API's default page is 20; the fixture has 14 entries, one per date.
    expect(await screen.findByText("Entries logged")).toBeInTheDocument();
    expect(screen.getAllByText("Lamb chops")).toHaveLength(14);
  });

  it("sends DELETE /api/sales/:id and confirms after the 204", async () => {
    const deletes: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "DELETE") deletes.push(new URL(request.url).pathname);
    });
    const user = userEvent.setup();
    renderHistory();

    await user.click((await screen.findAllByRole("button", { name: "•••" }))[0]);
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Entry deleted")).toBeInTheDocument();
    expect(deletes).toEqual([`/api/sales/${todayEntry}`]);
  });

  it("shows the API's message when the Sales entry is gone", async () => {
    server.use(http.delete("/api/sales/:id", () => problem(404, "NOT_FOUND", "Sales entry not found")));
    const user = userEvent.setup();
    renderHistory();

    await user.click((await screen.findAllByRole("button", { name: "•••" }))[0]);
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Sales entry not found")).toBeInTheDocument();
    expect(within(document.body).getByRole("button", { name: "Delete" })).toBeEnabled();
  });
});
