import { loadProductsPage } from "@/lib/loaders/products";
import { ProductsClient } from "./products-client";

export default async function ProductsPage() {
  await loadProductsPage();

  return (
    <div className="mx-auto max-w-md pb-28">
      <ProductsClient />
    </div>
  );
}
