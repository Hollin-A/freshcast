import { loadOnboardingPage } from "@/lib/loaders/onboarding";
import { OnboardingWizard } from "./onboarding-wizard";

export default async function OnboardingPage() {
  await loadOnboardingPage();

  return (
    <div className="flex min-h-screen flex-col bg-surface-page">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <OnboardingWizard />
      </div>
    </div>
  );
}
