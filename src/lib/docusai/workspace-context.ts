import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocusDocumentRecord } from "./schemas";
import type { DocusFolderRecord } from "./supabase-store";
import { formatWorkspaceCapabilities } from "./workspace-policy";

type WorkspaceAccount = {
  avatarUrl: string | null;
  email: string | null;
  fullName: string;
  userId: string;
};

type WorkspaceOrganization = {
  id: string;
  name: string;
  plan: string;
  role: string;
  slug: string;
};

export type WorkspaceContext = {
  account: WorkspaceAccount;
  codes: Array<{
    documentId: string;
    format: string;
    kind: string;
    pageNumber: number;
    rawValue: string;
  }>;
  documents: {
    byCategory: Record<string, number>;
    byFolder: Array<{ count: number; folderId: string | null; name: string }>;
    byStatus: Record<string, number>;
    byType: Record<string, number>;
    errorOrProcessing: DocusDocumentRecord[];
    favorites: DocusDocumentRecord[];
    firstUploaded: DocusDocumentRecord | null;
    heaviest: DocusDocumentRecord[];
    latestUploaded: DocusDocumentRecord | null;
    recent: DocusDocumentRecord[];
    total: number;
  };
  folders: {
    empty: DocusFolderRecord[];
    items: Array<DocusFolderRecord & { documentsCount: number }>;
    total: number;
  };
  organization: WorkspaceOrganization;
};

const increment = (counts: Record<string, number>, key: string | null) => {
  const safeKey = key?.trim() || "Uncategorized";
  counts[safeKey] = (counts[safeKey] || 0) + 1;
};

const formatDateTime = (value: string | null | undefined) => {
  if (!value) {
    return "no date";
  }

  try {
    return new Intl.DateTimeFormat("es", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
};

const formatFileSize = (bytes: number | null | undefined) => {
  if (!Number.isFinite(bytes) || !bytes) {
    return "no size";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${new Intl.NumberFormat("es", {
    maximumFractionDigits: unitIndex === 0 || value >= 10 ? 0 : 1,
  }).format(value)} ${units[unitIndex]}`;
};

const documentLine = (document: DocusDocumentRecord | null) =>
  document
    ? `${document.title} (${document.fileType}, ${document.status}, ${formatDateTime(
        document.createdAt,
      )})`
    : "None";

const compactDocuments = (documents: DocusDocumentRecord[]) =>
  documents
    .map(
      (document) =>
        `- ${document.title} | originalFileName=${document.originalFileName || "none"} | type=${document.fileType} | status=${document.status} | category=${document.category || "Uncategorized"} | pages=${document.pages} | size=${formatFileSize(document.fileSizeBytes)} | uploaded=${formatDateTime(document.createdAt)}`,
    )
    .join("\n") || "- None";

export async function buildWorkspaceContext(input: {
  documents: DocusDocumentRecord[];
  folders: DocusFolderRecord[];
  organizationId: string;
  supabase: SupabaseClient;
  userId: string;
}): Promise<WorkspaceContext> {
  const [
    { data: profile },
    { data: organization },
    { data: membership },
    { data: codeRows },
  ] = await Promise.all([
    input.supabase
      .from("profiles")
      .select("full_name, avatar_url")
      .eq("id", input.userId)
      .maybeSingle(),
    input.supabase
      .from("organizations")
      .select("id, name, slug, plan")
      .eq("id", input.organizationId)
      .maybeSingle(),
    input.supabase
      .from("organization_members")
      .select("role")
      .eq("organization_id", input.organizationId)
      .eq("user_id", input.userId)
      .eq("status", "active")
      .maybeSingle(),
    input.supabase
      .from("document_codes")
      .select("document_id, page_number, format, kind, raw_value")
      .eq("organization_id", input.organizationId)
      .limit(50),
  ]);
  const {
    data: { user },
  } = await input.supabase.auth.getUser();
  const byStatus: Record<string, number> = {};
  const byType: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const folderNames = new Map(
    input.folders.map((folder) => [folder.id, folder.name]),
  );
  const byFolderMap = new Map<
    string,
    { count: number; folderId: string | null; name: string }
  >();

  for (const folder of input.folders) {
    byFolderMap.set(folder.id, {
      count: 0,
      folderId: folder.id,
      name: folder.name,
    });
  }

  byFolderMap.set("root", { count: 0, folderId: null, name: "All documents" });

  for (const document of input.documents) {
    increment(byStatus, document.status);
    increment(byType, document.fileType);
    increment(byCategory, document.category);

    const folderKey = document.folderId || "root";
    const current = byFolderMap.get(folderKey) || {
      count: 0,
      folderId: document.folderId,
      name: document.folderId
        ? folderNames.get(document.folderId) || "Folder not found"
        : "All documents",
    };
    byFolderMap.set(folderKey, { ...current, count: current.count + 1 });
  }

  const sortedByCreatedAsc = [...input.documents].sort(
    (left, right) =>
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  );
  const sortedByCreatedDesc = [...sortedByCreatedAsc].reverse();
  const sortedBySizeDesc = [...input.documents].sort(
    (left, right) => (right.fileSizeBytes || 0) - (left.fileSizeBytes || 0),
  );
  const folderItems = input.folders.map((folder) => ({
    ...folder,
    documentsCount: byFolderMap.get(folder.id)?.count || 0,
  }));

  return {
    account: {
      avatarUrl:
        typeof profile?.avatar_url === "string" ? profile.avatar_url : null,
      email: user?.email || null,
      fullName:
        typeof profile?.full_name === "string" && profile.full_name.trim()
          ? profile.full_name.trim()
          : user?.email || "DocusAI User",
      userId: input.userId,
    },
    codes: (
      (codeRows || []) as Array<{
        document_id: string;
        format: string;
        kind: string;
        page_number: number;
        raw_value: string;
      }>
    ).map((code) => ({
      documentId: code.document_id,
      format: code.format,
      kind: code.kind,
      pageNumber: code.page_number,
      rawValue: code.raw_value,
    })),
    documents: {
      byCategory,
      byFolder: Array.from(byFolderMap.values()).sort(
        (left, right) => right.count - left.count,
      ),
      byStatus,
      byType,
      errorOrProcessing: input.documents
        .filter((document) => document.status !== "ready")
        .slice(0, 10),
      favorites: input.documents
        .filter((document) => document.isFavorite)
        .slice(0, 10),
      firstUploaded: sortedByCreatedAsc[0] || null,
      heaviest: sortedBySizeDesc.slice(0, 5),
      latestUploaded: sortedByCreatedDesc[0] || null,
      recent: sortedByCreatedDesc.slice(0, 8),
      total: input.documents.length,
    },
    folders: {
      empty: folderItems.filter((folder) => folder.documentsCount === 0),
      items: folderItems,
      total: input.folders.length,
    },
    organization: {
      id:
        typeof organization?.id === "string"
          ? organization.id
          : input.organizationId,
      name:
        typeof organization?.name === "string"
          ? organization.name
          : "Workspace",
      plan: typeof organization?.plan === "string" ? organization.plan : "free",
      role: typeof membership?.role === "string" ? membership.role : "owner",
      slug:
        typeof organization?.slug === "string"
          ? organization.slug
          : "workspace",
    },
  };
}

export function formatWorkspaceContextForPrompt(context: WorkspaceContext) {
  const folderLines =
    context.folders.items
      .map((folder) => `- ${folder.name}: ${folder.documentsCount} document(s)`)
      .join("\n") || "- None";
  const emptyFolderLines =
    context.folders.empty.map((folder) => `- ${folder.name}`).join("\n") ||
    "- None";
  const countsByFolder =
    context.documents.byFolder
      .map((folder) => `- ${folder.name}: ${folder.count}`)
      .join("\n") || "- None";
  const documentTitles = new Map(
    [
      ...context.documents.favorites,
      ...context.documents.recent,
      ...context.documents.heaviest,
      ...context.documents.errorOrProcessing,
      context.documents.firstUploaded,
      context.documents.latestUploaded,
    ]
      .filter((document): document is NonNullable<typeof document> =>
        Boolean(document),
      )
      .map((document) => [document.id, document.title]),
  );
  const codeLines =
    context.codes
      .slice(0, 20)
      .map(
        (code) =>
          `- document=${documentTitles.get(code.documentId) || code.documentId} | page=${code.pageNumber} | format=${code.format} | kind=${code.kind} | value=${code.rawValue}`,
      )
      .join("\n") || "- None";

  return [
    "Workspace context:",
    "",
    "User:",
    `- userId: ${context.account.userId}`,
    `- name: ${context.account.fullName}`,
    `- email: ${context.account.email || "no email"}`,
    `- avatar: ${context.account.avatarUrl || "no avatar"}`,
    "",
    "Organization/workspace:",
    `- organizationId: ${context.organization.id}`,
    `- name: ${context.organization.name}`,
    `- slug/username: ${context.organization.slug}`,
    `- plan: ${context.organization.plan}`,
    `- technical user role: ${context.organization.role}`,
    "",
    "Documents:",
    `- total: ${context.documents.total}`,
    `- by status: ${JSON.stringify(context.documents.byStatus)}`,
    `- by type: ${JSON.stringify(context.documents.byType)}`,
    `- by category: ${JSON.stringify(context.documents.byCategory)}`,
    `- first uploaded document: ${documentLine(context.documents.firstUploaded)}`,
    `- latest uploaded document: ${documentLine(context.documents.latestUploaded)}`,
    "",
    "Documents by folder:",
    countsByFolder,
    "",
    "Favorite documents:",
    compactDocuments(context.documents.favorites),
    "",
    "Recent documents:",
    compactDocuments(context.documents.recent),
    "",
    "Heaviest documents:",
    compactDocuments(context.documents.heaviest),
    "",
    "Documents with errors or in progress:",
    compactDocuments(context.documents.errorOrProcessing),
    "",
    `Folders: total=${context.folders.total}`,
    folderLines,
    "",
    "Empty folders:",
    emptyFolderLines,
    "",
    "Detected document codes:",
    codeLines,
    "",
    "Allowed capabilities:",
    formatWorkspaceCapabilities(),
  ].join("\n");
}
