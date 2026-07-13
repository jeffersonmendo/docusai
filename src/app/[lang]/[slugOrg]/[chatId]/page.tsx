import { redirect } from "next/navigation";

import { ChatWorkspace } from "@/components/docusai/chat-workspace";

export default async function OrganizationChatPage({
  params,
}: Readonly<{
  params: Promise<unknown>;
}>) {
  const { chatId, lang, slugOrg } = (await params) as {
    chatId: string;
    lang: string;
    slugOrg: string;
  };

  if (chatId === "profile") {
    redirect(`/${lang}/${slugOrg}/settings`);
  }

  return <ChatWorkspace initialSessionId={chatId} orgSlug={slugOrg} />;
}
