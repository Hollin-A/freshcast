import "server-only";
import type { BusinessResponse } from "@freshcast/shared";
import { prisma } from "@/lib/prisma";
import { requireBusiness } from "./require-business";

export type SettingsPageData = {
  userName: string;
  userEmail: string;
  emailVerified: boolean;
  businessName: string;
  businessType: BusinessResponse["type"];
  timezone: string;
  region: BusinessResponse["region"];
};

export async function loadSettingsPage(): Promise<SettingsPageData> {
  const { user, business } = await requireBusiness();
  // Not part of the API's contract until #46.
  const record = await prisma.user.findUnique({
    where: { id: user.id },
    select: { emailVerified: true },
  });
  return {
    userName: user.name || "",
    userEmail: user.email || "",
    emailVerified: !!record?.emailVerified,
    businessName: business.name,
    businessType: business.type,
    timezone: business.timezone,
    region: business.region,
  };
}
