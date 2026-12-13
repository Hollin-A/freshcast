import "server-only";
import { requireBusiness } from "./require-business";

export async function loadChatPage(): Promise<{ businessName: string }> {
  const { business } = await requireBusiness();
  return { businessName: business.name };
}
