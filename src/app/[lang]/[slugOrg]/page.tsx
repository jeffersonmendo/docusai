import { ChatWorkspace } from "@/components/docusai/chat-workspace";

export default async function OrganizationHomePage({
  params,
}: Readonly<{
  params: Promise<unknown>;
}>) {
  const { slugOrg } = (await params) as { slugOrg: string };

  return <ChatWorkspace orgSlug={slugOrg} />;
}
