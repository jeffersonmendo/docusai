import { DocumentsWorkspace } from "@/components/docusai/documents-workspace";

export default async function OrganizationDocumentsPage({
  params,
}: Readonly<{
  params: Promise<unknown>;
}>) {
  const { slugOrg } = (await params) as { slugOrg: string };

  return <DocumentsWorkspace orgSlug={slugOrg} showSidebar={false} />;
}
