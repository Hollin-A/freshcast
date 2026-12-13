import "server-only";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import type { BusinessResponse } from "@freshcast/shared";
import { auth } from "@/lib/auth";
import { getMyBusiness } from "@/lib/server-api";

export type SignedInUser = NonNullable<Session["user"]>;

/** The signed-in Vendor, or a redirect to `/login`. */
export async function requireUser(): Promise<SignedInUser> {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return session.user;
}

/**
 * The signed-in Vendor and their Business, for an `(app)` page. Redirects to
 * `/login` without a session and to `/onboarding` without a Business (every
 * Business is created onboarded).
 */
export async function requireBusiness(): Promise<{ user: SignedInUser; business: BusinessResponse }> {
  const user = await requireUser();
  const business = await getMyBusiness();
  if (!business) redirect("/onboarding");
  return { user, business };
}
