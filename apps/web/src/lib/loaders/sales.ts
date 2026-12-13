import "server-only";
import type { BusinessResponse } from "@freshcast/shared";
import { requireBusiness } from "./require-business";

export async function loadSalesPage(): Promise<{ businessType: BusinessResponse["type"] }> {
  const { business } = await requireBusiness();
  return { businessType: business.type };
}
