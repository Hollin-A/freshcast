import { loadChatPage } from "@/lib/loaders/chat";
import { ChatClient } from "./chat-client";

export default async function ChatPage() {
  const { businessName } = await loadChatPage();

  return (
    <div className="mx-auto flex max-w-md flex-col pb-28" style={{ height: "calc(100vh - 5rem)" }}>
      <ChatClient businessName={businessName} />
    </div>
  );
}
