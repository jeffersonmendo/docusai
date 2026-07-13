import { DocumentsWorkspace } from "@/components/docusai/documents-workspace";

export default async function OrganizationDocumentPage({
  params,
}: Readonly<{
  params: Promise<unknown>;
}>) {
  const { documentId, folderId, slugOrg } = (await params) as {
    documentId: string;
    folderId: string;
    slugOrg: string;
  };

  return (
    <DocumentsWorkspace
      documentId={documentId}
      folderId={folderId}
      orgSlug={slugOrg}
      showSidebar={false}
    />
  );
}
