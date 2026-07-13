import { DocumentsWorkspace } from "@/components/docusai/documents-workspace";

export default async function OrganizationFolderDocumentsPage({
  params,
}: Readonly<{
  params: Promise<unknown>;
}>) {
  const { folderId, slugOrg } = (await params) as {
    folderId: string;
    slugOrg: string;
  };

  return (
    <DocumentsWorkspace
      folderId={folderId}
      orgSlug={slugOrg}
      showSidebar={false}
    />
  );
}
