import "server-only";
import { getMyBusiness } from "@/lib/server-api";
import { requireUser } from "./require-business";

/**
 * Data for `(app)/layout.tsx`. Only checks sign-in: Onboarding renders inside
 * this layout, so it must not redirect a Vendor without a Business.
 */
export async function loadAppLayout(): Promise<{ chatBusinessName: string | null }> {
  await requireUser();
  const business = await getMyBusiness();
  return { chatBusinessName: business?.name ?? null };
}
