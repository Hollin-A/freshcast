import { loadSettingsPage } from "@/lib/loaders/settings";
import { SettingsClient } from "./settings-client";

export default async function SettingsPage() {
  const data = await loadSettingsPage();

  return (
    <div className="mx-auto max-w-md pb-28">
      <SettingsClient {...data} />
    </div>
  );
}
