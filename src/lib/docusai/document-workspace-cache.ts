import type { DocusDocumentRecord } from "./schemas";

export type DocumentsWorkspaceCache = {
  pageParams: unknown[];
  pages: Array<{
    documents: DocusDocumentRecord[];
    folders: unknown[];
    hasMore: boolean;
    nextOffset: number;
  }>;
};

export function upsertDocumentIntoWorkspaceCache(
  current: DocumentsWorkspaceCache | undefined,
  document: DocusDocumentRecord,
) {
  const firstPage = current?.pages[0];

  if (!current || !firstPage) {
    return current;
  }

  return {
    ...current,
    pages: [
      {
        ...firstPage,
        documents: [
          document,
          ...firstPage.documents.filter((item) => item.id !== document.id),
        ],
      },
      ...current.pages.slice(1),
    ],
  };
}
