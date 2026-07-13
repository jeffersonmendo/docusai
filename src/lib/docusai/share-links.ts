import type { DocusDocumentRecord } from "./schemas";

export type SharedDocumentLink = {
  token: string;
  documentId: string;
  organizationId: string;
  expiresAt: string;
  allowDownload: boolean;
  isActive: boolean;
  viewCount: number;
  createdAt: string;
};

export function createShareToken(document: DocusDocumentRecord) {
  return `share_${document.id.replace(/[^a-zA-Z0-9]/g, "_")}`;
}

export function createSharedLink(
  document: DocusDocumentRecord,
): SharedDocumentLink {
  return {
    token: createShareToken(document),
    documentId: document.id,
    organizationId: document.organizationId,
    expiresAt: "2026-07-31T23:59:59.000Z",
    allowDownload: document.allowDownload,
    isActive: true,
    viewCount: 0,
    createdAt: new Date().toISOString(),
  };
}
