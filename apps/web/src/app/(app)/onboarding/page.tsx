import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getMyBusiness } from "@/lib/server-api";
import { OnboardingWizard } from "./onboarding-wizard";

export default async function OnboardingPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  // Every Business is created onboarded, so having one means onboarding is done.
  if (await getMyBusiness()) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface-page">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <OnboardingWizard />
      </div>
    </div>
  );
}
