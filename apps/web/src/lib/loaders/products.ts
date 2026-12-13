import "server-only";
import { requireBusiness } from "./require-business";

export async function loadProductsPage(): Promise<void> {
  await requireBusiness();
}
