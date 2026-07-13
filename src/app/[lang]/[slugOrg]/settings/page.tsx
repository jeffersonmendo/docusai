import { SettingsWorkspace } from "@/components/docusai/settings-workspace";

export default async function OrganizationSettingsPage({
  params,
}: Readonly<{
  params: Promise<unknown>;
}>) {
  const { slugOrg } = (await params) as { slugOrg: string };

  return <SettingsWorkspace orgSlug={slugOrg} />;
}
