import { FCLogo } from "@/components/shared/fc-logo";

// Matches the installed App's launch screen (Figma's Loading screen), so the
// first load continues it without a change of colour.
export default function RootLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-inverse">
      <FCLogo variant="reversed" height={44} className="animate-pulse" />
    </div>
  );
}
