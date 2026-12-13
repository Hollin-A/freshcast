import "server-only";
import { redirect } from "next/navigation";
import { getMyBusiness } from "@/lib/server-api";
import { requireUser } from "./require-business";

/** Redirects a Vendor who already has a Business to the dashboard. */
export async function loadOnboardingPage(): Promise<void> {
  await requireUser();
  // Every Business is created onboarded, so having one means onboarding is done.
  if (await getMyBusiness()) redirect("/dashboard");
}
