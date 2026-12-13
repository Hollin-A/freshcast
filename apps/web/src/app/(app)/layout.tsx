import { loadAppLayout } from "@/lib/loaders/app-layout";
import { MobileNav } from "@/components/shared/mobile-nav";
import { ChatBubble } from "@/components/shared/chat-bubble";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { chatBusinessName } = await loadAppLayout();

  return (
    <>
      <main className="pb-20 overflow-x-hidden">{children}</main>
      <MobileNav />
      {chatBusinessName !== null && (
        <ChatBubble businessName={chatBusinessName} />
      )}
    </>
  );
}
