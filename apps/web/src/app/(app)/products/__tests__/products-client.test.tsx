import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Toaster } from "sonner";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/render";
import { server } from "@/test/msw/server";
import { ProductsClient } from "../products-client";

function renderProducts() {
  return renderWithProviders(
    <>
      <ProductsClient />
      <Toaster />
    </>,
  );
}

describe("ProductsClient", () => {
  it("lists the business's active products with their daily average", async () => {
    renderProducts();

    expect(await screen.findByText("Lamb chops")).toBeInTheDocument();
    expect(screen.getByText("Catalog · 4 products")).toBeInTheDocument();
    expect(screen.getByText(/avg 11.4 kg\/day/)).toBeInTheDocument();
  });

  it("shows the empty state when the catalog has no products", async () => {
    server.use(http.get("/api/products", () => HttpResponse.json([])));
    renderProducts();

    expect(
      await screen.findByText("No products yet. Add your first one above."),
    ).toBeInTheDocument();
  });

  it("shows the API's message when the product already exists", async () => {
    const user = userEvent.setup();
    renderProducts();
    await screen.findByText("Lamb chops");

    await user.type(screen.getByPlaceholderText("Add product or search…"), "lamb chops");
    await user.click(screen.getByRole("button", { name: "Add" }));

    expect(
      await screen.findByText("A Product with this name already exists"),
    ).toBeInTheDocument();
  });

  it("leaves out the daily average when the API omits the 7-day figures", async () => {
    server.use(
      http.get("/api/products", () =>
        HttpResponse.json([{ id: "prod_new", name: "Brisket", isActive: true }]),
      ),
    );
    renderProducts();

    await screen.findByText("Brisket");
    expect(screen.queryByText(/avg/)).not.toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });

  it("removes a product by sending isActive to PATCH /api/products/:id", async () => {
    const user = userEvent.setup();
    const sent: { id: unknown; body: unknown }[] = [];
    server.use(
      http.patch("/api/products/:id", async ({ request, params }) => {
        sent.push({ id: params.id, body: await request.json() });
        return HttpResponse.json({ id: params.id, name: "Lamb chops", defaultUnit: "kg", isActive: false });
      }),
    );
    renderProducts();
    await screen.findByText("Lamb chops");

    await user.click(screen.getAllByRole("button", { name: "×" })[0]);

    expect(await screen.findByText("Product removed")).toBeInTheDocument();
    expect(sent).toEqual([{ id: "prod_lamb", body: { isActive: false } }]);
  });
});
