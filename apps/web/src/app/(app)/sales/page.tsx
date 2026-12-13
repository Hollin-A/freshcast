import { loadSalesPage } from "@/lib/loaders/sales";
import { SalesInputClient } from "./sales-input-client";

export default async function SalesPage() {
  const { businessType } = await loadSalesPage();

  return (
    <div className="mx-auto max-w-md pb-28">
      <SalesInputClient businessType={businessType} />
    </div>
  );
}
