import "server-only";
import { requireBusiness } from "./require-business";

export async function loadDashboardPage(): Promise<{ vendorName: string; vendorInitial: string; businessName: string }> {
  const { user, business } = await requireBusiness();
  return {
    vendorName: user.name || "there",
    vendorInitial: (user.name?.[0] || "U").toUpperCase(),
    businessName: business.name,
  };
}
