import { loadDashboardPage } from "@/lib/loaders/dashboard";
import { DashboardClient } from "./dashboard-client";

export default async function DashboardPage() {
  const { vendorName, vendorInitial, businessName } = await loadDashboardPage();

  return (
    <div className="mx-auto max-w-md pb-28">
      <div className="flex items-center justify-between px-5 pt-14 pb-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-text-body">
            Good evening, {vendorName}
          </p>
          <h1 className="mt-0.5 text-title-lg font-medium tracking-tight text-text-headings">
            {businessName}
          </h1>
        </div>
        <a
          href="/settings"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-border-primary bg-surface-container-layer-1 text-base font-semibold text-text-headings"
        >
          {vendorInitial}
        </a>
      </div>
      <DashboardClient />
    </div>
  );
}
