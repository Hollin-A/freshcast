import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getMyBusiness } from "@/lib/server-api";
import { SettingsClient } from "./settings-client";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const [business, user] = await Promise.all([
    getMyBusiness(),
    // Not part of the API's contract until #46.
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { emailVerified: true },
    }),
  ]);
  if (!business) redirect("/onboarding");

  return (
    <div className="mx-auto max-w-md pb-28">
      <SettingsClient
        userName={session.user.name || ""}
        userEmail={session.user.email || ""}
        emailVerified={!!user?.emailVerified}
        businessName={business.name}
        businessType={business.type}
        timezone={business.timezone}
        region={business.region}
      />
    </div>
  );
}
