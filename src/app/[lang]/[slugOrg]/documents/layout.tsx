import { DocumentsWorkspaceShell } from "@/components/docusai/documents-workspace";

export default async function OrganizationDocumentsLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<unknown>;
}>) {
  const { slugOrg } = (await params) as { slugOrg: string };

  return (
    <DocumentsWorkspaceShell orgSlug={slugOrg}>
      {children}
    </DocumentsWorkspaceShell>
  );
}
