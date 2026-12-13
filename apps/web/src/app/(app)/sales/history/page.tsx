import { loadSalesHistoryPage } from "@/lib/loaders/sales-history";
import { SalesHistoryClient } from "./sales-history-client";

export default async function SalesHistoryPage() {
  await loadSalesHistoryPage();

  return (
    <div className="mx-auto max-w-md pb-28">
      <SalesHistoryClient />
    </div>
  );
}
