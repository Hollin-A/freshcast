import "server-only";
import { requireBusiness } from "./require-business";

export async function loadSalesHistoryPage(): Promise<void> {
  await requireBusiness();
}
