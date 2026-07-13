"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  IconArrowLeft,
  IconArrowRight,
  IconDownload,
  IconFileContent,
  IconFileDescription,
  IconFolder,
  IconFolderFilled,
  IconFolderOpenFilled,
  IconFolderPlus,
  IconFolderRemove,
  IconFolderUp,
  IconMoreHFilled,
  IconPencil,
  IconPlus,
  IconSearch,
  IconShare,
  IconStar,
  IconStarFilled,
  IconTrash,
  IconX,
} from "@/components/icons/reicon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Locale } from "@/i18n-config";
import { buildDocumentDownloadFileName } from "@/lib/docusai/document-download-name";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";
import type { DocusFolderRecord } from "@/lib/docusai/supabase-store";
import { withLocalePathname } from "@/lib/locale-path";
import { cn } from "@/lib/utils";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import { ButtonGroup } from "../ui/button-group";
import { DocumentPreview as DocumentPreviewAsset } from "./document-preview";
import { DocumentShareDialog } from "./document-share-dialog";

type DocumentsWorkspaceProps = {
  documentId?: string;
  folderId?: string;
  orgSlug: string;
  showSidebar?: boolean;
};

type DocumentsWorkspaceShellProps = {
  children: React.ReactNode;
  orgSlug: string;
};

type DocumentsWorkspaceData = {
  documents: DocusDocumentRecord[];
  hasMore: boolean;
  nextOffset: number;
};

type FoldersPageData = {
  folders: DocusFolderRecord[];
  hasMore: boolean;
  nextOffset: number;
};

const DOCUMENT_PAGE_SIZE = 24;
const FOLDER_PAGE_SIZE = 24;

const GRID_DOCUMENT_NAME_MAX_LENGTH = 42;
const BREADCRUMB_DOCUMENT_NAME_MAX_LENGTH = 44;
const WORKSPACE_NAVIGATION_HISTORY_LIMIT = 10;
type WorkspaceNavigationEntry = {
  href: string;
  label: string;
  type: "documents" | "folder" | "document";
};

type WorkspaceNavigationState = {
  entries: WorkspaceNavigationEntry[];
  index: number;
};

function orgHeaders(orgSlug: string) {
  return { "x-docusai-org-slug": orgSlug };
}

function documentDownloadFileName(document: DocusDocumentRecord) {
  return buildDocumentDownloadFileName({
    title: document.title,
    fileType: document.fileType,
    category: document.category,
    detectedDate: document.detectedDate,
  });
}

function formatCharacterCount(
  value: string | number | null | undefined,
  locale: string,
  t: (key: string) => string,
) {
  const count = typeof value === "number" ? value : (value?.length ?? 0);

  return `${new Intl.NumberFormat(locale).format(count)} ${
    count === 1 ? t("carácter") : t("caracteres")
  }`;
}

function truncateFileName(fileName: string, maxLength: number) {
  if (fileName.length <= maxLength) {
    return fileName;
  }

  const extensionStart = fileName.lastIndexOf(".");
  const dotExtension =
    extensionStart === -1 ? "" : fileName.slice(extensionStart);
  const baseName =
    extensionStart === -1 ? fileName : fileName.slice(0, extensionStart);
  const separator = "...";
  const availableBaseLength = Math.max(
    8,
    maxLength - dotExtension.length - separator.length,
  );
  const tailLength = Math.min(18, Math.floor(availableBaseLength * 0.45));
  const headLength = Math.max(6, availableBaseLength - tailLength);

  return `${baseName.slice(0, headLength)}${separator}${baseName.slice(
    -tailLength,
  )}${dotExtension}`;
}

function documentDisplayName(document: DocusDocumentRecord) {
  return truncateFileName(
    documentDownloadFileName(document),
    GRID_DOCUMENT_NAME_MAX_LENGTH,
  );
}

function documentBreadcrumbDisplayName(document: DocusDocumentRecord) {
  return truncateFileName(
    documentDownloadFileName(document),
    BREADCRUMB_DOCUMENT_NAME_MAX_LENGTH,
  );
}

function splitFileNameExtension(fileName: string) {
  const extensionStart = fileName.lastIndexOf(".");

  if (extensionStart <= 0) {
    return { baseName: fileName, dotExtension: "" };
  }

  return {
    baseName: fileName.slice(0, extensionStart),
    dotExtension: fileName.slice(extensionStart),
  };
}

function FileNameText({
  className,
  fileName,
  title,
}: {
  className?: string;
  fileName: string;
  title?: string;
}) {
  const { baseName, dotExtension } = splitFileNameExtension(fileName);

  return (
    <span
      className={cn("inline-flex min-w-0 max-w-full", className)}
      title={title || fileName}
    >
      <span className="min-w-0 truncate">{baseName}</span>
      {dotExtension ? <span className="shrink-0">{dotExtension}</span> : null}
    </span>
  );
}

async function fetchDocumentsWorkspace(
  orgSlug: string,
  offset = 0,
  folderId: string | null = null,
): Promise<DocumentsWorkspaceData> {
  const searchParams = new URLSearchParams({
    offset: String(offset),
    limit: String(DOCUMENT_PAGE_SIZE),
  });

  if (folderId) {
    searchParams.set("folderId", folderId);
  }

  const response = await fetch(
    `/api/documents/workspace?${searchParams.toString()}`,
    { headers: orgHeaders(orgSlug) },
  );

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(data?.error || "No pude cargar documentos.");
  }

  return response.json() as Promise<DocumentsWorkspaceData>;
}

async function fetchFolders(
  orgSlug: string,
  offset = 0,
): Promise<FoldersPageData> {
  const searchParams = new URLSearchParams({
    offset: String(offset),
    limit: String(FOLDER_PAGE_SIZE),
  });

  const response = await fetch(`/api/folders?${searchParams.toString()}`, {
    headers: orgHeaders(orgSlug),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(data?.error || "No pude cargar carpetas.");
  }

  return response.json() as Promise<FoldersPageData>;
}

async function fetchFolderById(input: {
  folderId: string;
  orgSlug: string;
}): Promise<{ folder: DocusFolderRecord }> {
  const response = await fetch(`/api/folders/${input.folderId}`, {
    headers: orgHeaders(input.orgSlug),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(data?.error || "No pude cargar la carpeta.");
  }

  return response.json() as Promise<{ folder: DocusFolderRecord }>;
}

async function fetchDocumentById(input: {
  documentId: string;
  orgSlug: string;
}): Promise<{ document: DocusDocumentRecord }> {
  const response = await fetch(`/api/documents/${input.documentId}`, {
    headers: orgHeaders(input.orgSlug),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(data?.error || "No pude cargar el documento.");
  }

  return response.json() as Promise<{ document: DocusDocumentRecord }>;
}

async function createFolder(input: {
  name: string;
  orgSlug: string;
  parentId: string | null;
}): Promise<{ folder: DocusFolderRecord }> {
  const response = await fetch("/api/folders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...orgHeaders(input.orgSlug),
    },
    body: JSON.stringify(input),
  });
  const data = (await response.json().catch(() => null)) as {
    error?: string;
    folder?: DocusFolderRecord;
  } | null;

  if (!response.ok || !data?.folder) {
    throw new Error(data?.error || "No pude crear la carpeta.");
  }

  return { folder: data.folder };
}

async function updateFolder(input: {
  folderId: string;
  name: string;
  orgSlug: string;
}): Promise<{ folder: DocusFolderRecord }> {
  const response = await fetch(`/api/folders/${input.folderId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...orgHeaders(input.orgSlug),
    },
    body: JSON.stringify({ name: input.name }),
  });
  const data = (await response.json().catch(() => null)) as {
    error?: string;
    folder?: DocusFolderRecord;
  } | null;

  if (!response.ok || !data?.folder) {
    throw new Error(data?.error || "No pude renombrar la carpeta.");
  }

  return { folder: data.folder };
}

async function deleteFolder(input: {
  folderId: string;
  orgSlug: string;
}): Promise<void> {
  const response = await fetch(`/api/folders/${input.folderId}`, {
    method: "DELETE",
    headers: orgHeaders(input.orgSlug),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(data?.error || "No pude eliminar la carpeta.");
  }
}

async function updateDocument(input: {
  documentId: string;
  folderId?: string | null;
  isFavorite?: boolean;
  orgSlug: string;
}): Promise<{ document: DocusDocumentRecord }> {
  const response = await fetch(`/api/documents/${input.documentId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...orgHeaders(input.orgSlug),
    },
    body: JSON.stringify({
      folderId: input.folderId,
      isFavorite: input.isFavorite,
    }),
  });
  const data = (await response.json().catch(() => null)) as {
    document?: DocusDocumentRecord;
    error?: string;
  } | null;

  if (!response.ok || !data?.document) {
    throw new Error(data?.error || "No pude actualizar el documento.");
  }

  return { document: data.document };
}

function folderHref(orgSlug: string, folderId: string | null, locale?: Locale) {
  const pathname = folderId
    ? `/${orgSlug}/documents/${folderId}`
    : `/${orgSlug}/documents`;

  return locale ? withLocalePathname(locale, pathname) : pathname;
}

function documentHref(
  orgSlug: string,
  document: DocusDocumentRecord,
  locale?: Locale,
) {
  const pathname = `/${orgSlug}/documents/${document.folderId || "root"}/${document.id}`;

  return locale ? withLocalePathname(locale, pathname) : pathname;
}

function documentHrefFromRoute(input: {
  documentId: string;
  folderId: string | null;
  locale?: Locale;
  orgSlug: string;
}) {
  const pathname = `/${input.orgSlug}/documents/${input.folderId || "root"}/${input.documentId}`;

  return input.locale ? withLocalePathname(input.locale, pathname) : pathname;
}

function workspaceNavigationStorageKey(orgSlug: string) {
  return `docusai:${orgSlug}:documents-workspace-navigation`;
}

function folderListScrollStorageKey(orgSlug: string) {
  return `docusai:${orgSlug}:documents-folder-sidebar-scroll`;
}

function readFolderListScrollPosition(orgSlug: string) {
  try {
    const rawPosition = window.sessionStorage.getItem(
      folderListScrollStorageKey(orgSlug),
    );
    const position = rawPosition ? Number(rawPosition) : 0;

    return Number.isFinite(position) && position > 0 ? position : 0;
  } catch {
    return 0;
  }
}

function writeFolderListScrollPosition(orgSlug: string, scrollTop: number) {
  try {
    window.sessionStorage.setItem(
      folderListScrollStorageKey(orgSlug),
      String(Math.max(0, Math.round(scrollTop))),
    );
  } catch {
    // Ignore unavailable storage; scroll persistence is progressive UX.
  }
}

function isWorkspaceNavigationEntry(
  value: unknown,
): value is WorkspaceNavigationEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<WorkspaceNavigationEntry>;

  return (
    typeof candidate.href === "string" &&
    typeof candidate.label === "string" &&
    (candidate.type === "documents" ||
      candidate.type === "folder" ||
      candidate.type === "document")
  );
}

function readWorkspaceNavigationState(
  orgSlug: string,
): WorkspaceNavigationState {
  try {
    const rawState = window.localStorage.getItem(
      workspaceNavigationStorageKey(orgSlug),
    );

    if (!rawState) {
      return { entries: [], index: -1 };
    }

    const parsedState = JSON.parse(
      rawState,
    ) as Partial<WorkspaceNavigationState>;
    const entries = Array.isArray(parsedState.entries)
      ? parsedState.entries.filter(isWorkspaceNavigationEntry)
      : [];
    const index =
      typeof parsedState.index === "number" &&
      parsedState.index >= 0 &&
      parsedState.index < entries.length
        ? parsedState.index
        : entries.length - 1;

    return { entries, index };
  } catch {
    return { entries: [], index: -1 };
  }
}

function writeWorkspaceNavigationState(
  orgSlug: string,
  state: WorkspaceNavigationState,
) {
  window.localStorage.setItem(
    workspaceNavigationStorageKey(orgSlug),
    JSON.stringify(state),
  );
}

function updateWorkspaceNavigationTrace(input: {
  currentEntry: WorkspaceNavigationEntry;
  orgSlug: string;
  pendingIndex: number | null;
  state: WorkspaceNavigationState;
}) {
  const { currentEntry, orgSlug, pendingIndex, state } = input;
  const pendingEntry =
    pendingIndex == null ? undefined : state.entries[pendingIndex];

  if (pendingIndex != null && pendingEntry?.href === currentEntry.href) {
    const entries = state.entries.map((entry, index) =>
      index === pendingIndex ? currentEntry : entry,
    );
    const nextState = { entries, index: pendingIndex };

    writeWorkspaceNavigationState(orgSlug, nextState);

    return nextState;
  }

  const currentEntryAtIndex = state.entries[state.index];

  if (currentEntryAtIndex?.href === currentEntry.href) {
    const entries = state.entries.map((entry, index) =>
      index === state.index ? currentEntry : entry,
    );
    const nextState = { entries, index: state.index };

    writeWorkspaceNavigationState(orgSlug, nextState);

    return nextState;
  }

  const baseEntries =
    state.index >= 0 ? state.entries.slice(0, state.index + 1) : state.entries;
  const entries = [...baseEntries, currentEntry].slice(
    -WORKSPACE_NAVIGATION_HISTORY_LIMIT,
  );
  const nextState = { entries, index: entries.length - 1 };

  writeWorkspaceNavigationState(orgSlug, nextState);

  return nextState;
}

function FlatFolderIcon({ open }: { open: boolean }) {
  return open ? (
    <IconFolderOpenFilled className="text-blue-400" color="" />
  ) : (
    <IconFolderFilled />
  );
}

function isDocumentProcessing(document: DocusDocumentRecord) {
  return document.status === "uploading" || document.status === "processing";
}

function documentExtension(document: DocusDocumentRecord) {
  const extensions: Record<DocusDocumentRecord["fileType"], string> = {
    pdf: "PDF",
    word: "DOCX",
    excel: "XLSX",
    powerpoint: "PPTX",
    text: "TXT",
    markdown: "MD",
    csv: "CSV",
    rtf: "RTF",
    image: "IMG",
  };

  return extensions[document.fileType];
}

function formatDate(value: string, locale: string, t: (key: string) => string) {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return t("No disponible");
  }
}

function formatFileSize(
  bytes: number | null | undefined,
  locale: string,
  t: (key: string) => string,
) {
  if (!Number.isFinite(bytes) || !bytes) {
    return t("No disponible");
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const maximumFractionDigits = unitIndex === 0 || value >= 10 ? 0 : 1;

  return `${new Intl.NumberFormat(locale, {
    maximumFractionDigits,
  }).format(value)} ${units[unitIndex]}`;
}

function InfoRow({
  className,
  label,
  value,
}: {
  className?: string;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1 border-b pb-3", className)}>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="break-words font-medium">{value}</dd>
    </div>
  );
}

function FolderSidebarSkeleton() {
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-hidden p-3">
      {Array.from({ length: 7 }).map((_, index) => (
        <div className="flex items-center gap-2" key={index.toString()}>
          <Skeleton className="size-9 shrink-0 rounded-md" />
          <Skeleton className="h-9 flex-1 rounded-md" />
          <Skeleton className="size-9 shrink-0 rounded-md" />
        </div>
      ))}
    </div>
  );
}

function DocumentGridSkeleton() {
  return (
    <ul className="grid auto-rows-fr grid-cols-2 gap-4 p-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {Array.from({ length: 12 }).map((_, index) => (
        <li className="min-w-0" key={index.toString()}>
          <div className="flex h-full w-full flex-col rounded-lg p-2">
            <div className="flex h-[150px] w-full items-center justify-center rounded-md bg-muted/30">
              <Skeleton className="h-[112px] w-20 rounded-md" />
            </div>
            <div className="mt-2 flex min-h-[3rem] flex-col gap-1">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function DocumentDetailSkeleton() {
  return (
    <section className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 hidden h-12 items-center justify-between gap-4 border-b bg-background/95 p-4 backdrop-blur xl:flex">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="size-3 rounded-full" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="size-3 rounded-full" />
          <Skeleton className="h-4 min-w-0 flex-1" />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="size-9 rounded-md" key={index.toString()} />
          ))}
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-6 p-4">
        <div className="flex min-h-[260px] items-center justify-center p-4">
          <Skeleton className="h-[240px] w-[180px] rounded-lg" />
        </div>

        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-7 w-64 max-w-full" />
              <Skeleton className="h-6 w-14 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          </section>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="flex flex-col gap-2 border-b pb-3 sm:col-span-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-2/3" />
            </div>
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                className="flex flex-col gap-2 border-b pb-3"
                key={index.toString()}
              >
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-5 w-32" />
              </div>
            ))}
            <div className="flex flex-col gap-2 border-b pb-3 sm:col-span-2">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-5 w-full" />
            </div>
          </dl>

          <section className="flex flex-col gap-2">
            <Skeleton className="h-4 w-12" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-6 w-16 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-14 rounded-full" />
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}

export function DocumentsWorkspaceShell({
  children,
  orgSlug,
}: DocumentsWorkspaceShellProps) {
  return (
    <div className="grid h-[calc(100svh-3.5rem)] max-h-[calc(100svh-3.5rem)] w-full min-h-0 grid-cols-1 overflow-hidden overscroll-contain xl:grid-cols-[18rem_minmax(0,1fr)]">
      <DocumentsFolderSidebar orgSlug={orgSlug} />
      {children}
    </div>
  );
}

type DocumentsFolderSidebarProps = {
  orgSlug: string;
};

function DocumentsFolderSidebar({ orgSlug }: DocumentsFolderSidebarProps) {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentLocale: Locale = params.lang === "en" ? "en" : "es";
  const { t } = useTranslation("common");
  const routeFolderId =
    typeof params.folderId === "string" ? params.folderId : null;
  const routeDocumentId =
    typeof params.documentId === "string" ? params.documentId : null;
  const activeFolderId = routeFolderId === "root" ? null : routeFolderId;
  const [folderName, setFolderName] = useState("");
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [isRenameFolderOpen, setIsRenameFolderOpen] = useState(false);
  const [isDeleteFolderOpen, setIsDeleteFolderOpen] = useState(false);
  const [folderAction, setFolderAction] = useState<DocusFolderRecord | null>(
    null,
  );
  const [renameFolderName, setRenameFolderName] = useState("");
  const [navigationState, setNavigationState] =
    useState<WorkspaceNavigationState>({
      entries: [],
      index: -1,
    });
  const [pendingNavigationHref, setPendingNavigationHref] = useState<
    string | null
  >(null);
  const pendingNavigationIndexRef = useRef<number | null>(null);
  const pendingNavigationHrefRef = useRef<string | null>(null);
  const folderLoadMoreRef = useRef<HTMLDivElement | null>(null);

  const {
    data: foldersData,
    error: foldersError,
    fetchNextPage: fetchNextFoldersPage,
    hasNextPage: hasNextFoldersPage,
    isFetchingNextPage: isFetchingNextFoldersPage,
    isLoading: isFoldersLoading,
  } = useInfiniteQuery({
    queryKey: ["docusai", "folders", orgSlug],
    queryFn: ({ pageParam }) => fetchFolders(orgSlug, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.nextOffset : undefined,
  });

  const folders = useMemo(() => {
    const uniqueFolders = new Map<string, DocusFolderRecord>();

    for (const folder of foldersData?.pages.flatMap((page) => page.folders) ||
      []) {
      uniqueFolders.set(folder.id, folder);
    }

    return Array.from(uniqueFolders.values());
  }, [foldersData]);

  const selectedFolder = folders.find((folder) => folder.id === activeFolderId);

  const refreshWorkspace = () => {
    queryClient.invalidateQueries({
      queryKey: ["docusai", "documents-workspace", orgSlug],
    });
    queryClient.invalidateQueries({
      queryKey: ["docusai", "folders", orgSlug],
    });
    window.dispatchEvent(new Event("docusai:sidebar-refresh"));
  };

  const createFolderMutation = useMutation({
    mutationFn: createFolder,
    onSuccess: ({ folder }) => {
      toast.success("Carpeta creada.");
      setFolderName("");
      setIsCreateFolderOpen(false);
      refreshWorkspace();
      router.push(folderHref(orgSlug, folder.id, currentLocale));
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error ? caught.message : "No pude crear la carpeta.",
      );
    },
  });
  const updateFolderMutation = useMutation({
    mutationFn: updateFolder,
    onSuccess: () => {
      toast.success("Carpeta renombrada.");
      setIsRenameFolderOpen(false);
      setFolderAction(null);
      setRenameFolderName("");
      refreshWorkspace();
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? caught.message
          : "No pude renombrar la carpeta.",
      );
    },
  });
  const deleteFolderMutation = useMutation({
    mutationFn: deleteFolder,
    onSuccess: (_, variables) => {
      toast.success("Carpeta eliminada.");
      setIsDeleteFolderOpen(false);
      setFolderAction(null);
      refreshWorkspace();

      if (activeFolderId === variables.folderId) {
        router.push(withLocalePathname(currentLocale, `/${orgSlug}/documents`));
      }
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? caught.message
          : "No pude eliminar la carpeta.",
      );
    },
  });

  useEffect(() => {
    const target = folderLoadMoreRef.current;

    if (!target || !hasNextFoldersPage) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextFoldersPage) {
          void fetchNextFoldersPage();
        }
      },
      { rootMargin: "180px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [fetchNextFoldersPage, hasNextFoldersPage, isFetchingNextFoldersPage]);

  const currentNavigationEntry = useMemo<WorkspaceNavigationEntry>(() => {
    if (routeDocumentId) {
      return {
        href: documentHrefFromRoute({
          documentId: routeDocumentId,
          folderId: activeFolderId,
          orgSlug,
          locale: currentLocale,
        }),
        label: "Documento",
        type: "document",
      };
    }

    if (activeFolderId) {
      return {
        href: folderHref(orgSlug, activeFolderId, currentLocale),
        label: selectedFolder?.name || "Carpeta",
        type: "folder",
      };
    }

    return {
      href: folderHref(orgSlug, null, currentLocale),
      label: "Documentos",
      type: "documents",
    };
  }, [activeFolderId, orgSlug, routeDocumentId, selectedFolder, currentLocale]);

  useEffect(() => {
    const pendingHref = pendingNavigationHrefRef.current;

    setNavigationState(() => {
      const nextState = updateWorkspaceNavigationTrace({
        currentEntry: currentNavigationEntry,
        orgSlug,
        pendingIndex: pendingNavigationIndexRef.current,
        state: readWorkspaceNavigationState(orgSlug),
      });

      pendingNavigationIndexRef.current = null;

      return nextState;
    });

    if (pendingHref === currentNavigationEntry.href) {
      pendingNavigationHrefRef.current = null;
      setPendingNavigationHref(null);
    }
  }, [currentNavigationEntry, orgSlug]);

  const goToNavigationIndex = (nextIndex: number) => {
    if (pendingNavigationHrefRef.current) {
      return;
    }

    const storedState = readWorkspaceNavigationState(orgSlug);
    const entry = storedState.entries[nextIndex];

    if (!entry) {
      return;
    }

    const nextState = { ...storedState, index: nextIndex };

    pendingNavigationIndexRef.current = nextIndex;
    pendingNavigationHrefRef.current = entry.href;
    setPendingNavigationHref(entry.href);
    setNavigationState(nextState);
    writeWorkspaceNavigationState(orgSlug, nextState);
    router.push(entry.href);
  };

  const isWorkspaceNavigationPending = pendingNavigationHref !== null;
  const canGoBack = !isWorkspaceNavigationPending && navigationState.index > 0;
  const canGoForward =
    !isWorkspaceNavigationPending &&
    navigationState.index >= 0 &&
    navigationState.index < navigationState.entries.length - 1;

  const submitFolder = () => {
    const name = folderName.trim();

    if (!name) {
      toast.error("Escribe un nombre para la carpeta.");
      return;
    }

    createFolderMutation.mutate({
      name,
      orgSlug,
      parentId: activeFolderId,
    });
  };

  const openRenameFolder = (folder: DocusFolderRecord) => {
    setFolderAction(folder);
    setRenameFolderName(folder.name);
    setIsRenameFolderOpen(true);
  };

  const openDeleteFolder = (folder: DocusFolderRecord) => {
    setFolderAction(folder);
    setIsDeleteFolderOpen(true);
  };

  const submitRenameFolder = () => {
    const name = renameFolderName.trim();

    if (!folderAction || !name) {
      toast.error("Escribe un nombre para la carpeta.");
      return;
    }

    updateFolderMutation.mutate({
      folderId: folderAction.id,
      name,
      orgSlug,
    });
  };

  const submitDeleteFolder = () => {
    if (!folderAction) {
      return;
    }

    deleteFolderMutation.mutate({ folderId: folderAction.id, orgSlug });
  };

  return (
    <aside className="hidden min-h-0 w-full flex-col border-b bg-background xl:flex xl:border-r xl:border-b-0">
      <div className="flex h-12 items-center gap-2 border-b p-3">
        <ButtonGroup>
          <Button
            disabled={!canGoBack}
            onClick={(event) => {
              event.stopPropagation();
              goToNavigationIndex(navigationState.index - 1);
            }}
            size="icon"
            variant={"outline"}
          >
            <IconArrowLeft />
            <span className="sr-only">{t("Volver")}</span>
          </Button>
          <Button
            disabled={!canGoForward}
            onClick={(event) => {
              event.stopPropagation();
              goToNavigationIndex(navigationState.index + 1);
            }}
            size="icon"
            variant={"outline"}
          >
            <IconArrowRight />
            <span className="sr-only">{t("Siguiente")}</span>
          </Button>
        </ButtonGroup>
        <Dialog open={isCreateFolderOpen} onOpenChange={setIsCreateFolderOpen}>
          <DialogTrigger
            render={<Button className="flex-1" variant="outline" />}
          >
            <IconPlus data-icon="inline-start" />
            {t("Crear carpeta")}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("Nueva carpeta")}</DialogTitle>
              <DialogDescription>
                {t(
                  "Crea una carpeta para organizar documentos de esta organización.",
                )}
              </DialogDescription>
            </DialogHeader>
            <Input
              autoFocus
              onChange={(event) => setFolderName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  submitFolder();
                }
              }}
              placeholder={t("Nombre de la carpeta")}
              value={folderName}
            />
            <DialogFooter>
              <Button
                disabled={createFolderMutation.isPending}
                onClick={submitFolder}
              >
                {t("Crear carpeta")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Button
          nativeButton={false}
          size={"icon-lg"}
          variant={"outline"}
          render={
            <Link
              href={withLocalePathname(currentLocale, `/${orgSlug}/documents`)}
            />
          }
        >
          <IconFolderRemove />
          <span className="sr-only">{t("Ver todos los documentos")}</span>
        </Button>
      </div>

      {isFoldersLoading ? (
        <FolderSidebarSkeleton />
      ) : (
        <ScrollArea className="min-h-0 w-full flex-1 p-2">
          <div className="flex min-h-full flex-col gap-1">
            {foldersError ? (
              <Empty className="min-h-48">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <IconFolder />
                  </EmptyMedia>
                  <EmptyTitle>{t("No pude cargar carpetas")}</EmptyTitle>
                  <EmptyDescription>
                    {foldersError instanceof Error
                      ? foldersError.message
                      : t("Error inesperado.")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : folders.length ? (
              <>
                {folders.map((folder) => {
                  const isActive = folder.id === activeFolderId;

                  return (
                    <ButtonGroup
                      key={folder.id}
                      className={cn("w-full transition-all rounded-md", {
                        "bg-muted/50": isActive,
                      })}
                    >
                      <Button
                        className="min-w-0 flex-1 justify-start hover:bg-transparent!"
                        nativeButton={false}
                        render={
                          <Link
                            href={folderHref(orgSlug, folder.id, currentLocale)}
                          />
                        }
                        variant={isActive ? "ghost" : "ghost"}
                      >
                        <FlatFolderIcon open={isActive} />
                        <span
                          className={cn("truncate", {
                            "text-blue-500": isActive,
                          })}
                        >
                          {folder.name}
                        </span>
                      </Button>

                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              className={"hover:bg-transparent!"}
                              size={"icon-lg"}
                              variant={isActive ? "ghost" : "ghost"}
                            />
                          }
                        >
                          <IconMoreHFilled />
                          <span className="sr-only">
                            {t("Acciones de carpeta", { name: folder.name })}
                          </span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" side="right">
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              onClick={() => openRenameFolder(folder)}
                            >
                              <IconPencil />
                              {t("Renombrar")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openDeleteFolder(folder)}
                              variant="destructive"
                            >
                              <IconTrash />
                              {t("Eliminar")}
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </ButtonGroup>
                  );
                })}
                <div
                  aria-hidden="true"
                  className="flex h-10 items-center justify-center"
                  ref={folderLoadMoreRef}
                >
                  {isFetchingNextFoldersPage ? (
                    <Skeleton className="h-5 w-24 rounded-full" />
                  ) : null}
                </div>
              </>
            ) : (
              <Empty className="min-h-48">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <IconFolder />
                  </EmptyMedia>
                  <EmptyTitle>{t("Sin carpetas")}</EmptyTitle>
                  <EmptyDescription>
                    {t(
                      "Crea tu primera carpeta para organizar tus documentos.",
                    )}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    onClick={() => setIsCreateFolderOpen(true)}
                    size="sm"
                    variant="outline"
                  >
                    <IconPlus data-icon="inline-start" />
                    {t("Crear carpeta")}
                  </Button>
                </EmptyContent>
              </Empty>
            )}
          </div>
        </ScrollArea>
      )}

      <AlertDialog
        open={isDeleteFolderOpen}
        onOpenChange={setIsDeleteFolderOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Eliminar carpeta")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Los documentos volverán a la vista principal. Esta acción no elimina los documentos.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteFolderMutation.isPending}
              onClick={submitDeleteFolder}
            >
              {t("Eliminar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isRenameFolderOpen} onOpenChange={setIsRenameFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Renombrar carpeta")}</DialogTitle>
            <DialogDescription>
              {t("Cambia el nombre de la carpeta sin mover sus documentos.")}
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            onChange={(event) => setRenameFolderName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                submitRenameFolder();
              }
            }}
            value={renameFolderName}
          />
          <DialogFooter>
            <Button
              disabled={updateFolderMutation.isPending}
              onClick={submitRenameFolder}
            >
              {t("Guardar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
}

export function DocumentsWorkspace({
  documentId,
  folderId,
  orgSlug,
  showSidebar = true,
}: DocumentsWorkspaceProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const params = useParams<{ lang?: string }>();
  const currentLocale: Locale = params.lang === "en" ? "en" : "es";
  const { t } = useTranslation("common");
  const isMobile = useIsMobile();
  const [query, setQuery] = useState("");
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    null,
  );
  const [folderName, setFolderName] = useState("");
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [isFoldersDrawerOpen, setIsFoldersDrawerOpen] = useState(false);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isRenameFolderOpen, setIsRenameFolderOpen] = useState(false);
  const [isDeleteFolderOpen, setIsDeleteFolderOpen] = useState(false);
  const [folderAction, setFolderAction] = useState<DocusFolderRecord | null>(
    null,
  );
  const [renameFolderName, setRenameFolderName] = useState("");
  const [isMoveDialogOpen, setIsMoveDialogOpen] = useState(false);
  const [documentToMove, setDocumentToMove] =
    useState<DocusDocumentRecord | null>(null);
  const [documentToShare, setDocumentToShare] =
    useState<DocusDocumentRecord | null>(null);
  const [moveFolderId, setMoveFolderId] = useState("__all__");
  const [navigationState, setNavigationState] =
    useState<WorkspaceNavigationState>({
      entries: [],
      index: -1,
    });
  const [pendingNavigationHref, setPendingNavigationHref] = useState<
    string | null
  >(null);
  const pendingNavigationIndexRef = useRef<number | null>(null);
  const pendingNavigationHrefRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const documentLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const folderLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const folderListScrollRef = useRef<HTMLDivElement | null>(null);
  const isRestoringFolderListScrollRef = useRef(false);
  const activeFolderId = folderId === "root" ? null : folderId || null;
  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isDocumentsLoading,
  } = useInfiniteQuery({
    queryKey: ["docusai", "documents-workspace", orgSlug, activeFolderId],
    queryFn: ({ pageParam }) =>
      fetchDocumentsWorkspace(orgSlug, pageParam, activeFolderId),
    initialPageParam: 0,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.nextOffset : undefined,
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) =>
        page.documents.some(isDocumentProcessing),
      )
        ? 2000
        : false,
  });

  const {
    data: foldersData,
    error: foldersError,
    fetchNextPage: fetchNextFoldersPage,
    hasNextPage: hasNextFoldersPage,
    isFetchingNextPage: isFetchingNextFoldersPage,
    isLoading: isFoldersLoading,
  } = useInfiniteQuery({
    queryKey: ["docusai", "folders", orgSlug],
    queryFn: ({ pageParam }) => fetchFolders(orgSlug, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.nextOffset : undefined,
  });

  const refreshWorkspace = () => {
    queryClient.invalidateQueries({
      queryKey: ["docusai", "documents-workspace", orgSlug],
    });
    queryClient.invalidateQueries({
      queryKey: ["docusai", "folders", orgSlug],
    });
    window.dispatchEvent(new Event("docusai:sidebar-refresh"));
  };

  const persistFolderListScrollPosition = () => {
    const folderList = folderListScrollRef.current;

    if (!folderList) {
      return;
    }

    writeFolderListScrollPosition(orgSlug, folderList.scrollTop);
  };

  const navigateWithinWorkspace = (href: string) => {
    persistFolderListScrollPosition();
    router.push(href);
  };

  const selectedDocumentQuery = useQuery({
    enabled: Boolean(documentId),
    queryKey: ["docusai", "document", orgSlug, documentId],
    queryFn: () =>
      fetchDocumentById({
        documentId: documentId || "",
        orgSlug,
      }),
  });

  const createFolderMutation = useMutation({
    mutationFn: createFolder,
    onSuccess: ({ folder }) => {
      toast.success("Carpeta creada.");
      setFolderName("");
      setIsCreateFolderOpen(false);
      refreshWorkspace();
      router.push(folderHref(orgSlug, folder.id, currentLocale));
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error ? caught.message : "No pude crear la carpeta.",
      );
    },
  });
  const updateFolderMutation = useMutation({
    mutationFn: updateFolder,
    onSuccess: () => {
      toast.success("Carpeta renombrada.");
      setIsRenameFolderOpen(false);
      setFolderAction(null);
      setRenameFolderName("");
      refreshWorkspace();
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? caught.message
          : "No pude renombrar la carpeta.",
      );
    },
  });
  const deleteFolderMutation = useMutation({
    mutationFn: deleteFolder,
    onSuccess: (_, variables) => {
      toast.success("Carpeta eliminada.");
      setIsDeleteFolderOpen(false);
      setFolderAction(null);
      refreshWorkspace();

      if (activeFolderId === variables.folderId) {
        router.push(withLocalePathname(currentLocale, `/${orgSlug}/documents`));
      }
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? caught.message
          : "No pude eliminar la carpeta.",
      );
    },
  });
  const updateDocumentMutation = useMutation({
    mutationFn: updateDocument,
    onSuccess: ({ document }) => {
      refreshWorkspace();
      setIsMoveDialogOpen(false);
      setDocumentToMove(null);

      queryClient.invalidateQueries({
        queryKey: ["docusai", "document", orgSlug, document.id],
      });

      if (documentId === document.id) {
        navigateWithinWorkspace(documentHref(orgSlug, document, currentLocale));
      }
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? caught.message
          : "No pude actualizar el documento.",
      );
    },
  });

  const folders = useMemo(() => {
    const uniqueFolders = new Map<string, DocusFolderRecord>();

    for (const folder of foldersData?.pages.flatMap((page) => page.folders) ||
      []) {
      uniqueFolders.set(folder.id, folder);
    }

    return Array.from(uniqueFolders.values());
  }, [foldersData]);
  const selectedFolderFromList = folders.find(
    (folder) => folder.id === activeFolderId,
  );
  const selectedFolderQuery = useQuery({
    enabled: Boolean(activeFolderId && !selectedFolderFromList),
    queryKey: ["docusai", "folder", orgSlug, activeFolderId],
    queryFn: () =>
      fetchFolderById({
        folderId: activeFolderId || "",
        orgSlug,
      }),
  });
  const documents = useMemo(() => {
    const uniqueDocuments = new Map<string, DocusDocumentRecord>();

    for (const document of data?.pages.flatMap((page) => page.documents) ||
      []) {
      uniqueDocuments.set(document.id, document);
    }

    return Array.from(uniqueDocuments.values());
  }, [data]);
  const selectedFolder =
    selectedFolderFromList || selectedFolderQuery.data?.folder || null;
  const selectedDocument =
    selectedDocumentQuery.data?.document ||
    documents.find((document) => document.id === documentId);
  const selectedGridDocument = documents.find(
    (document) => document.id === selectedDocumentId,
  );
  const visibleDocuments = useMemo(() => {
    return documents.filter((document) => {
      const matchesFolder = activeFolderId
        ? document.folderId === activeFolderId
        : true;
      const matchesQuery =
        `${document.title} ${document.description} ${document.category} ${document.tags.join(" ")}`
          .toLowerCase()
          .includes(query.toLowerCase());

      return matchesFolder && matchesQuery;
    });
  }, [activeFolderId, documents, query]);

  useEffect(() => {
    const target = documentLoadMoreRef.current;

    if (!target || !hasNextPage) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "320px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  useEffect(() => {
    const target = folderLoadMoreRef.current;

    if (!target || !hasNextFoldersPage) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextFoldersPage) {
          void fetchNextFoldersPage();
        }
      },
      { rootMargin: "180px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [fetchNextFoldersPage, hasNextFoldersPage, isFetchingNextFoldersPage]);

  useEffect(() => {
    const folderList = folderListScrollRef.current;

    if (!folderList || isFoldersLoading || !folders.length) {
      return;
    }

    const targetScrollTop = readFolderListScrollPosition(orgSlug);

    if (targetScrollTop <= 0) {
      return;
    }

    isRestoringFolderListScrollRef.current = true;

    let attempts = 0;
    let animationFrame = 0;
    let releaseTimeout = 0;

    const restoreScroll = () => {
      attempts += 1;
      folderList.scrollTop = targetScrollTop;

      const hasEnoughScrollableHeight =
        folderList.scrollHeight - folderList.clientHeight >= targetScrollTop;
      const reachedTarget =
        Math.abs(folderList.scrollTop - targetScrollTop) <= 2;

      if ((!hasEnoughScrollableHeight || !reachedTarget) && attempts < 30) {
        animationFrame = window.requestAnimationFrame(restoreScroll);
        return;
      }

      releaseTimeout = window.setTimeout(() => {
        isRestoringFolderListScrollRef.current = false;
      }, 100);
    };

    animationFrame = window.requestAnimationFrame(restoreScroll);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.clearTimeout(releaseTimeout);
      isRestoringFolderListScrollRef.current = false;
    };
  }, [folders.length, isFoldersLoading, orgSlug]);

  useEffect(() => {
    if (!isSearchExpanded || isSearchFocused || query.trim()) {
      return;
    }

    const timeout = window.setTimeout(() => {
      if (!document.activeElement?.matches("input")) {
        setIsSearchExpanded(false);
      }
    }, 3000);

    return () => window.clearTimeout(timeout);
  }, [isSearchExpanded, isSearchFocused, query]);

  const currentNavigationEntry = useMemo<WorkspaceNavigationEntry>(() => {
    if (documentId) {
      return {
        href: selectedDocument
          ? documentHref(orgSlug, selectedDocument, currentLocale)
          : documentHrefFromRoute({
              documentId,
              folderId: activeFolderId,
              locale: currentLocale,
              orgSlug,
            }),
        label: selectedDocument?.title || "Documento",
        type: "document",
      };
    }

    if (activeFolderId) {
      return {
        href: folderHref(orgSlug, activeFolderId, currentLocale),
        label: selectedFolder?.name || "Carpeta",
        type: "folder",
      };
    }

    return {
      href: folderHref(orgSlug, null, currentLocale),
      label: "Documentos",
      type: "documents",
    };
  }, [
    activeFolderId,
    currentLocale,
    documentId,
    orgSlug,
    selectedDocument,
    selectedFolder,
  ]);

  useEffect(() => {
    const pendingHref = pendingNavigationHrefRef.current;

    setNavigationState(() => {
      const nextState = updateWorkspaceNavigationTrace({
        currentEntry: currentNavigationEntry,
        orgSlug,
        pendingIndex: pendingNavigationIndexRef.current,
        state: readWorkspaceNavigationState(orgSlug),
      });

      pendingNavigationIndexRef.current = null;

      return nextState;
    });

    if (pendingHref === currentNavigationEntry.href) {
      pendingNavigationHrefRef.current = null;
      setPendingNavigationHref(null);
    }
  }, [currentNavigationEntry, orgSlug]);

  const goToNavigationIndex = (nextIndex: number) => {
    if (pendingNavigationHrefRef.current) {
      return;
    }

    const storedState = readWorkspaceNavigationState(orgSlug);
    const entry = storedState.entries[nextIndex];

    if (!entry) {
      return;
    }

    const nextState = { ...storedState, index: nextIndex };

    pendingNavigationIndexRef.current = nextIndex;
    pendingNavigationHrefRef.current = entry.href;
    setPendingNavigationHref(entry.href);
    setNavigationState(nextState);
    writeWorkspaceNavigationState(orgSlug, nextState);
    router.push(entry.href);
  };

  const isWorkspaceNavigationPending = pendingNavigationHref !== null;
  const canGoBack = !isWorkspaceNavigationPending && navigationState.index > 0;
  const canGoForward =
    !isWorkspaceNavigationPending &&
    navigationState.index >= 0 &&
    navigationState.index < navigationState.entries.length - 1;

  const expandSearch = () => {
    setIsSearchExpanded(true);
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const collapseSearch = () => {
    setQuery("");
    setIsSearchExpanded(false);
    setIsSearchFocused(false);
  };

  const selectedGridDocumentIsVisible = visibleDocuments.some(
    (document) => document.id === selectedDocumentId,
  );

  if (selectedDocumentId && !selectedGridDocumentIsVisible) {
    setSelectedDocumentId(null);
  }

  const downloadDocument = (document: DocusDocumentRecord) => {
    window.open(
      `/api/documents/${document.id}/download?orgSlug=${orgSlug}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const openShareDocument = (document: DocusDocumentRecord) => {
    setDocumentToShare(document);
  };

  const toggleFavorite = (document: DocusDocumentRecord) => {
    updateDocumentMutation.mutate({
      documentId: document.id,
      isFavorite: !document.isFavorite,
      orgSlug,
    });
  };

  const submitFolder = () => {
    const name = folderName.trim();

    if (!name) {
      toast.error("Escribe un nombre para la carpeta.");
      return;
    }

    createFolderMutation.mutate({
      name,
      orgSlug,
      parentId: activeFolderId,
    });
  };

  const openRenameFolder = (folder: DocusFolderRecord) => {
    setFolderAction(folder);
    setRenameFolderName(folder.name);
    setIsRenameFolderOpen(true);
  };

  const openDeleteFolder = (folder: DocusFolderRecord) => {
    setFolderAction(folder);
    setIsDeleteFolderOpen(true);
  };

  const submitRenameFolder = () => {
    const name = renameFolderName.trim();

    if (!folderAction || !name) {
      toast.error("Escribe un nombre para la carpeta.");
      return;
    }

    updateFolderMutation.mutate({
      folderId: folderAction.id,
      name,
      orgSlug,
    });
  };

  const submitDeleteFolder = () => {
    if (!folderAction) {
      return;
    }

    deleteFolderMutation.mutate({ folderId: folderAction.id, orgSlug });
  };

  const openMoveDocument = (document: DocusDocumentRecord) => {
    setDocumentToMove(document);
    setMoveFolderId(document.folderId || "__all__");
    setIsMoveDialogOpen(true);
  };

  const submitMoveDocument = () => {
    const targetDocument = documentToMove || selectedDocument;

    if (!targetDocument) {
      return;
    }

    updateDocumentMutation.mutate({
      documentId: targetDocument.id,
      folderId: moveFolderId === "__all__" ? null : moveFolderId,
      orgSlug,
    });
  };

  return (
    <div className="flex h-[calc(100svh-3.5rem)] max-h-[calc(100svh-3.5rem)] w-full min-h-0 overflow-hidden overscroll-contain">
      {showSidebar ? (
        <aside className="hidden min-h-0 w-full flex-col border-b bg-background xl:flex xl:border-r xl:border-b-0">
          <div className="flex h-12 items-center gap-2 border-b p-3">
            <ButtonGroup>
              <Button
                disabled={!canGoBack}
                onClick={(event) => {
                  event.stopPropagation();
                  goToNavigationIndex(navigationState.index - 1);
                }}
                size="icon"
                variant={"outline"}
              >
                <IconArrowLeft />
                <span className="sr-only">{t("Volver")}</span>
              </Button>
              <Button
                disabled={!canGoForward}
                onClick={(event) => {
                  event.stopPropagation();
                  goToNavigationIndex(navigationState.index + 1);
                }}
                size="icon"
                variant={"outline"}
              >
                <IconArrowRight />
                <span className="sr-only">{t("Siguiente")}</span>
              </Button>
            </ButtonGroup>
            <Dialog
              open={isCreateFolderOpen}
              onOpenChange={setIsCreateFolderOpen}
            >
              <DialogTrigger
                render={<Button className="flex-1" variant="outline" />}
              >
                <IconPlus data-icon="inline-start" />
                {t("Crear carpeta")}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("Nueva carpeta")}</DialogTitle>
                  <DialogDescription>
                    {t(
                      "Crea una carpeta para organizar documentos de esta organización.",
                    )}
                  </DialogDescription>
                </DialogHeader>
                <Input
                  autoFocus
                  onChange={(event) => setFolderName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      submitFolder();
                    }
                  }}
                  placeholder={t("Nombre de la carpeta")}
                  value={folderName}
                />
                <DialogFooter>
                  <Button
                    disabled={createFolderMutation.isPending}
                    onClick={submitFolder}
                  >
                    {t("Crear carpeta")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button
              nativeButton={false}
              size={"icon-lg"}
              variant={"outline"}
              render={
                <Link
                  href={withLocalePathname(
                    currentLocale,
                    `/${orgSlug}/documents`,
                  )}
                />
              }
            >
              <IconFolderRemove />
              <span className="sr-only">{t("Ver todos los documentos")}</span>
            </Button>
          </div>

          {isFoldersLoading ? (
            <FolderSidebarSkeleton />
          ) : (
            <div
              className="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-y-auto p-3"
              onScroll={(event) => {
                if (isRestoringFolderListScrollRef.current) {
                  return;
                }

                writeFolderListScrollPosition(
                  orgSlug,
                  event.currentTarget.scrollTop,
                );
              }}
              ref={folderListScrollRef}
            >
              {foldersError ? (
                <Empty className="min-h-48">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <IconFolder />
                    </EmptyMedia>
                    <EmptyTitle>{t("No pude cargar carpetas")}</EmptyTitle>
                    <EmptyDescription>
                      {foldersError instanceof Error
                        ? foldersError.message
                        : t("Error inesperado.")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : folders.length ? (
                <>
                  {folders.map((folder) => {
                    const isActive = folder.id === activeFolderId;

                    return (
                      <ButtonGroup
                        key={folder.id}
                        className={cn("w-full transition-all rounded-md", {
                          "bg-muted/50": isActive,
                        })}
                      >
                        <Button
                          className="min-w-0 flex-1  justify-start hover:bg-transparent!"
                          onClick={() =>
                            navigateWithinWorkspace(
                              folderHref(orgSlug, folder.id, currentLocale),
                            )
                          }
                          onPointerDown={persistFolderListScrollPosition}
                          variant={isActive ? "ghost" : "ghost"}
                        >
                          <FlatFolderIcon open={isActive} />
                          <span
                            className={cn("truncate", {
                              "text-blue-500": isActive,
                            })}
                          >
                            {folder.name}
                          </span>
                        </Button>

                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                className={"hover:bg-transparent!"}
                                variant={isActive ? "ghost" : "ghost"}
                                size={"icon-lg"}
                              />
                            }
                          >
                            <IconMoreHFilled />
                            <span className="sr-only">
                              {t("Acciones de carpeta", { name: folder.name })}
                            </span>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent side="right" align="start">
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => openRenameFolder(folder)}
                              >
                                <IconPencil />
                                {t("Renombrar")}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => openDeleteFolder(folder)}
                                variant="destructive"
                              >
                                <IconTrash />
                                {t("Eliminar")}
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </ButtonGroup>
                    );
                  })}
                  <div
                    aria-hidden="true"
                    className="flex h-10 items-center justify-center"
                    ref={folderLoadMoreRef}
                  >
                    {isFetchingNextFoldersPage ? (
                      <Skeleton className="h-5 w-24 rounded-full" />
                    ) : null}
                  </div>
                </>
              ) : (
                <Empty className="min-h-48">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <IconFolder />
                    </EmptyMedia>
                    <EmptyTitle>{t("Sin carpetas")}</EmptyTitle>
                    <EmptyDescription>
                      {t(
                        "Crea tu primera carpeta para organizar tus documentos.",
                      )}
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      onClick={() => setIsCreateFolderOpen(true)}
                      size="sm"
                      variant="outline"
                    >
                      <IconPlus data-icon="inline-start" />
                      {t("Crear carpeta")}
                    </Button>
                  </EmptyContent>
                </Empty>
              )}
            </div>
          )}
        </aside>
      ) : null}

      <Drawer
        open={isFoldersDrawerOpen}
        onOpenChange={setIsFoldersDrawerOpen}
        showSwipeHandle={isMobile}
        swipeDirection={isMobile ? "down" : "right"}
      >
        <DrawerContent className="w-full data-[swipe-axis=x]:sm:!w-[400px] data-[swipe-axis=x]:sm:!max-w-[400px]">
          <DrawerHeader className="border-b p-6 pb-4 pr-14">
            <DrawerTitle>{t("Carpetas")}</DrawerTitle>
            <DrawerDescription>
              {t(
                "Abre una carpeta para filtrar la vista principal de documentos.",
              )}
            </DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="flex flex-col gap-2 px-4">
            <Button
              className="justify-start"
              nativeButton={false}
              onClick={() => setIsFoldersDrawerOpen(false)}
              render={
                <Link
                  href={withLocalePathname(
                    currentLocale,
                    `/${orgSlug}/documents`,
                  )}
                />
              }
              variant={!activeFolderId ? "secondary" : "ghost"}
            >
              <IconFolderRemove data-icon="inline-start" />
              {t("Todos los documentos")}
            </Button>
            {isFoldersLoading ? (
              <FolderSidebarSkeleton />
            ) : foldersError ? (
              <Empty className="min-h-48">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <IconFolder />
                  </EmptyMedia>
                  <EmptyTitle>{t("No pude cargar carpetas")}</EmptyTitle>
                  <EmptyDescription>
                    {(foldersError as Error | null) instanceof Error
                      ? (foldersError as Error).message
                      : t("Error inesperado.")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : folders.length ? (
              <div
                className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto"
                onScroll={(event) => {
                  if (isRestoringFolderListScrollRef.current) {
                    return;
                  }

                  writeFolderListScrollPosition(
                    orgSlug,
                    event.currentTarget.scrollTop,
                  );
                }}
                ref={folderListScrollRef}
              >
                {folders.map((folder) => {
                  const isActive = folder.id === activeFolderId;

                  return (
                    <ButtonGroup
                      key={folder.id}
                      className={cn("w-full rounded-md transition-all", {
                        "bg-muted/50": isActive,
                      })}
                    >
                      <Button
                        className="min-w-0 flex-1 justify-start hover:bg-transparent!"
                        onClick={() => {
                          navigateWithinWorkspace(
                            folderHref(orgSlug, folder.id, currentLocale),
                          );
                          setIsFoldersDrawerOpen(false);
                        }}
                        onPointerDown={persistFolderListScrollPosition}
                        variant={isActive ? "ghost" : "ghost"}
                      >
                        <FlatFolderIcon open={isActive} />
                        <span
                          className={cn("truncate", {
                            "text-blue-500": isActive,
                          })}
                        >
                          {folder.name}
                        </span>
                      </Button>

                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              className="hover:bg-transparent!"
                              size="icon-lg"
                              variant={isActive ? "ghost" : "ghost"}
                            />
                          }
                        >
                          <IconMoreHFilled />
                          <span className="sr-only">
                            {t("Acciones de carpeta", { name: folder.name })}
                          </span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" side="right">
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              onClick={() => openRenameFolder(folder)}
                            >
                              <IconPencil />
                              {t("Renombrar")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openDeleteFolder(folder)}
                              variant="destructive"
                            >
                              <IconTrash />
                              {t("Eliminar")}
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </ButtonGroup>
                  );
                })}
                <div
                  aria-hidden="true"
                  className="flex h-10 items-center justify-center"
                  ref={folderLoadMoreRef}
                >
                  {isFetchingNextFoldersPage ? (
                    <Skeleton className="h-5 w-24 rounded-full" />
                  ) : null}
                </div>
              </div>
            ) : (
              <Empty className="min-h-48">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <IconFolder />
                  </EmptyMedia>
                  <EmptyTitle>{t("Sin carpetas")}</EmptyTitle>
                  <EmptyDescription>
                    {t(
                      "Crea tu primera carpeta para organizar tus documentos.",
                    )}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    onClick={() => setIsCreateFolderOpen(true)}
                    size="sm"
                    variant="outline"
                  >
                    <IconPlus data-icon="inline-start" />
                    {t("Crear carpeta")}
                  </Button>
                </EmptyContent>
              </Empty>
            )}
          </DrawerBody>
        </DrawerContent>
      </Drawer>

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden overscroll-contain">
        <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center justify-between gap-2 border-b bg-background/95 p-2 backdrop-blur xl:hidden">
          {isSearchExpanded ? (
            <div className="flex min-w-0 flex-1 justify-end md:justify-center">
              <InputGroup className="w-full md:w-1/2">
                <InputGroupAddon>
                  <IconSearch />
                </InputGroupAddon>
                <InputGroupInput
                  onBlur={() => setIsSearchFocused(false)}
                  onChange={(event) => setQuery(event.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  placeholder={t("Buscar documentos")}
                  ref={searchInputRef}
                  value={query}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    aria-label={t("Cerrar búsqueda")}
                    onClick={collapseSearch}
                    size="icon-xs"
                  >
                    <IconX />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
          ) : (
            <>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <ButtonGroup>
                  <Button
                    disabled={!canGoBack}
                    onClick={(event) => {
                      event.stopPropagation();
                      goToNavigationIndex(navigationState.index - 1);
                    }}
                    size="icon"
                    variant="outline"
                  >
                    <IconArrowLeft />
                    <span className="sr-only">{t("Volver")}</span>
                  </Button>
                  <Button
                    disabled={!canGoForward}
                    onClick={(event) => {
                      event.stopPropagation();
                      goToNavigationIndex(navigationState.index + 1);
                    }}
                    size="icon"
                    variant="outline"
                  >
                    <IconArrowRight />
                    <span className="sr-only">{t("Siguiente")}</span>
                  </Button>
                </ButtonGroup>
                <Button
                  onClick={() => setIsFoldersDrawerOpen(true)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <IconFolderUp />
                  <span className="sr-only">{t("Abrir carpetas")}</span>
                </Button>
                <Dialog
                  open={isCreateFolderOpen}
                  onOpenChange={setIsCreateFolderOpen}
                >
                  <DialogTrigger
                    render={<Button size="icon" variant="outline" />}
                  >
                    <IconFolderPlus />
                    <span className="sr-only">{t("Crear carpeta")}</span>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{t("Nueva carpeta")}</DialogTitle>
                      <DialogDescription>
                        {t(
                          "Crea una carpeta para organizar documentos de esta organización.",
                        )}
                      </DialogDescription>
                    </DialogHeader>
                    <Input
                      autoFocus
                      onChange={(event) => setFolderName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          submitFolder();
                        }
                      }}
                      placeholder={t("Nombre de la carpeta")}
                      value={folderName}
                    />
                    <DialogFooter>
                      <Button
                        disabled={createFolderMutation.isPending}
                        onClick={submitFolder}
                      >
                        {t("Crear carpeta")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
              <div className="flex min-w-0 flex-1 justify-end gap-2">
                <Button
                  onClick={expandSearch}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <IconSearch />
                  <span className="sr-only">{t("Buscar documentos")}</span>
                </Button>
                <Button
                  disabled={!selectedGridDocument && !selectedDocument}
                  onClick={(event) => {
                    event.stopPropagation();
                    const targetDocument =
                      selectedGridDocument || selectedDocument;

                    if (targetDocument) {
                      openShareDocument(targetDocument);
                    }
                  }}
                  size="icon"
                  variant="outline"
                >
                  <IconShare />
                  <span className="sr-only">{t("Compartir seleccionado")}</span>
                </Button>
                <Button
                  disabled={!selectedGridDocument && !selectedDocument}
                  onClick={(event) => {
                    event.stopPropagation();
                    const targetDocument =
                      selectedGridDocument || selectedDocument;

                    if (targetDocument) {
                      toggleFavorite(targetDocument);
                    }
                  }}
                  size="icon"
                  variant="outline"
                >
                  {(selectedGridDocument || selectedDocument)?.isFavorite ? (
                    <IconStarFilled />
                  ) : (
                    <IconStar />
                  )}
                  <span className="sr-only">{t("Favorito seleccionado")}</span>
                </Button>
                <Button
                  disabled={!selectedGridDocument && !selectedDocument}
                  onClick={(event) => {
                    event.stopPropagation();
                    const targetDocument =
                      selectedGridDocument || selectedDocument;

                    if (targetDocument) {
                      openMoveDocument(targetDocument);
                    }
                  }}
                  size="icon"
                  variant="outline"
                >
                  <IconFolder />
                  <span className="sr-only">{t("Mover seleccionado")}</span>
                </Button>
                <Button
                  disabled={
                    !(selectedGridDocument || selectedDocument)?.allowDownload
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    const targetDocument =
                      selectedGridDocument || selectedDocument;

                    if (targetDocument) {
                      downloadDocument(targetDocument);
                    }
                  }}
                  size="icon"
                  variant="outline"
                >
                  <IconDownload />
                  <span className="sr-only">{t("Descargar seleccionado")}</span>
                </Button>
              </div>
            </>
          )}
        </header>
        <ScrollArea className="min-h-0 flex-1">
          {documentId &&
          (isDocumentsLoading || selectedDocumentQuery.isLoading) ? (
            <DocumentDetailSkeleton />
          ) : selectedDocument ? (
            <section className="flex min-h-full flex-col">
              <header className="sticky top-0 z-10 hidden h-12 items-center justify-between gap-4 border-b bg-background/95 p-4 backdrop-blur xl:flex">
                <Breadcrumb className="min-w-0 flex-1">
                  <BreadcrumbList className="min-w-0 flex-nowrap overflow-hidden">
                    <BreadcrumbItem className="shrink-0">
                      <BreadcrumbLink
                        render={
                          <Link href={folderHref(orgSlug, null, currentLocale)}>
                            {t("Documentos")}
                          </Link>
                        }
                      />
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="shrink-0" />
                    <BreadcrumbItem className="min-w-0 shrink">
                      <BreadcrumbLink
                        className="block max-w-32 truncate md:max-w-56"
                        render={
                          <Link
                            href={folderHref(
                              orgSlug,
                              activeFolderId,
                              currentLocale,
                            )}
                          >
                            {selectedFolder?.name || "Todos"}
                          </Link>
                        }
                      />
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="shrink-0" />
                    <BreadcrumbItem className="min-w-0 flex-1">
                      <BreadcrumbPage className="min-w-0 max-w-full truncate">
                        <FileNameText
                          fileName={documentBreadcrumbDisplayName(
                            selectedDocument,
                          )}
                          title={documentDownloadFileName(selectedDocument)}
                        />
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    onClick={() => openMoveDocument(selectedDocument)}
                    size="icon"
                    variant="outline"
                  >
                    <IconFolder />
                    <span className="sr-only">{t("Mover")}</span>
                  </Button>
                  <Button
                    onClick={() => openShareDocument(selectedDocument)}
                    size="icon"
                    variant="outline"
                  >
                    <IconShare />
                    <span className="sr-only">{t("Compartir")}</span>
                  </Button>
                  <Button
                    onClick={() => toggleFavorite(selectedDocument)}
                    size="icon"
                    variant="outline"
                  >
                    {selectedDocument.isFavorite ? (
                      <IconStarFilled />
                    ) : (
                      <IconStar />
                    )}
                    <span className="sr-only">{t("Favorito")}</span>
                  </Button>
                  <Button
                    disabled={!selectedDocument.allowDownload}
                    onClick={() => downloadDocument(selectedDocument)}
                    size="icon"
                    variant="outline"
                  >
                    <IconDownload />
                    <span className="sr-only">{t("Descargar")}</span>
                  </Button>
                </div>
              </header>
              <div className="flex flex-1 flex-col gap-6 p-4">
                <div className="flex min-h-[260px] items-center justify-center p-4">
                  <span className="relative flex h-[240px] w-[240px] items-center justify-center overflow-hidden">
                    <DocumentPreviewAsset
                      className="rounded-sm"
                      document={selectedDocument}
                      orgSlug={orgSlug}
                      size="large"
                    />
                  </span>
                </div>

                <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                  <section className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-semibold text-2xl tracking-tight">
                        {selectedDocument.title}
                      </h1>
                      <Badge variant="outline">
                        {documentExtension(selectedDocument)}
                      </Badge>
                      <Badge variant="secondary">
                        {selectedDocument.category}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-sm leading-6">
                      {selectedDocument.description ||
                        selectedDocument.aiSummary ||
                        t("Sin descripción disponible.")}
                    </p>
                  </section>

                  <dl className="grid gap-4 text-sm sm:grid-cols-2">
                    <InfoRow
                      className="sm:col-span-2"
                      label={t("Nombre")}
                      value={selectedDocument.title}
                    />
                    <InfoRow
                      label={t("Tipo")}
                      value={
                        <Badge variant="outline">
                          {documentExtension(selectedDocument)}
                        </Badge>
                      }
                    />
                    <InfoRow
                      label={t("Categoría")}
                      value={
                        <Badge variant="secondary">
                          {selectedDocument.category}
                        </Badge>
                      }
                    />
                    <InfoRow
                      label={t("Páginas")}
                      value={selectedDocument.pages}
                    />
                    <InfoRow
                      label={t("Creado")}
                      value={formatDate(
                        selectedDocument.createdAt,
                        currentLocale,
                        t,
                      )}
                    />
                    <InfoRow
                      label={t("Tamaño")}
                      value={formatFileSize(
                        selectedDocument.fileSizeBytes,
                        currentLocale,
                        t,
                      )}
                    />
                    <InfoRow
                      className="sm:col-span-2"
                      label={t("Slug / nombre de descarga")}
                      value={documentDownloadFileName(selectedDocument)}
                    />
                    <InfoRow
                      className="sm:col-span-2"
                      label={t("Texto extraído")}
                      value={formatCharacterCount(
                        selectedDocument.extractedTextCharacterCount ??
                          selectedDocument.extractedText,
                        currentLocale,
                        t,
                      )}
                    />
                  </dl>

                  <section className="flex flex-col gap-2">
                    <h2 className="font-medium text-sm">{t("Tags")}</h2>
                    <div className="flex flex-wrap gap-2">
                      {selectedDocument.tags.length ? (
                        selectedDocument.tags.map((tag) => (
                          <Badge key={tag} variant="outline">
                            {tag}
                          </Badge>
                        ))
                      ) : (
                        <p className="text-muted-foreground text-sm">
                          {t("Sin tags.")}
                        </p>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            </section>
          ) : documentId && selectedDocumentQuery.isError ? (
            <Empty className="min-h-full rounded-none">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <IconFileDescription />
                </EmptyMedia>
                <EmptyTitle>{t("Documento no encontrado")}</EmptyTitle>
                <EmptyDescription>
                  {t(
                    "El documento no existe, fue eliminado o no pertenece a esta organización.",
                  )}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  onClick={() =>
                    router.push(
                      folderHref(orgSlug, activeFolderId, currentLocale),
                    )
                  }
                  size="sm"
                  variant="outline"
                >
                  {t("Volver a documentos")}
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <section className="flex min-h-full flex-col">
              <header className="sticky top-0 z-10 hidden h-12 items-center justify-between gap-4 border-b bg-background/95 p-4 backdrop-blur xl:flex">
                <div className="flex min-w-0 items-center gap-2">
                  <Breadcrumb className="min-w-0">
                    <BreadcrumbList className="min-w-0 flex-nowrap overflow-hidden">
                      {activeFolderId ? (
                        <>
                          <BreadcrumbItem className="shrink-0">
                            <BreadcrumbLink
                              render={
                                <Link
                                  href={folderHref(
                                    orgSlug,
                                    null,
                                    currentLocale,
                                  )}
                                >
                                  {t("Documentos")}
                                </Link>
                              }
                            />
                          </BreadcrumbItem>
                          <BreadcrumbSeparator className="shrink-0" />
                          <BreadcrumbItem className="min-w-0">
                            <BreadcrumbPage className="block max-w-48 truncate md:max-w-72">
                              {selectedFolder?.name || "Carpeta"}
                            </BreadcrumbPage>
                          </BreadcrumbItem>
                        </>
                      ) : (
                        <BreadcrumbItem>
                          <BreadcrumbPage>{t("Documentos")}</BreadcrumbPage>
                        </BreadcrumbItem>
                      )}
                    </BreadcrumbList>
                  </Breadcrumb>
                </div>
                <div className="flex flex-col gap-2 xl:flex-row md:items-center">
                  <div className="flex items-center gap-2">
                    <Button
                      disabled={!selectedGridDocument}
                      onClick={(event) => {
                        event.stopPropagation();

                        if (selectedGridDocument) {
                          openShareDocument(selectedGridDocument);
                        }
                      }}
                      size="icon"
                      variant="outline"
                    >
                      <IconShare />
                      <span className="sr-only">
                        {t("Compartir seleccionado")}
                      </span>
                    </Button>
                    <Button
                      disabled={!selectedGridDocument}
                      onClick={(event) => {
                        event.stopPropagation();

                        if (selectedGridDocument) {
                          toggleFavorite(selectedGridDocument);
                        }
                      }}
                      size="icon"
                      variant="outline"
                    >
                      {selectedGridDocument?.isFavorite ? (
                        <IconStarFilled />
                      ) : (
                        <IconStar />
                      )}
                      <span className="sr-only">
                        {t("Favorito seleccionado")}
                      </span>
                    </Button>
                    <Button
                      disabled={!selectedGridDocument}
                      onClick={(event) => {
                        event.stopPropagation();

                        if (selectedGridDocument) {
                          openMoveDocument(selectedGridDocument);
                        }
                      }}
                      size="icon"
                      variant="outline"
                    >
                      <IconFolder />
                      <span className="sr-only">{t("Mover seleccionado")}</span>
                    </Button>
                    <Button
                      disabled={
                        !selectedGridDocument ||
                        !selectedGridDocument.allowDownload
                      }
                      onClick={(event) => {
                        event.stopPropagation();

                        if (selectedGridDocument) {
                          downloadDocument(selectedGridDocument);
                        }
                      }}
                      size="icon"
                      variant="outline"
                    >
                      <IconDownload />
                      <span className="sr-only">
                        {t("Descargar seleccionado")}
                      </span>
                    </Button>
                  </div>
                  <InputGroup className="md:w-72">
                    <InputGroupAddon>
                      <IconSearch />
                    </InputGroupAddon>
                    <InputGroupInput
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder={t("Buscar documentos")}
                      value={query}
                    />
                  </InputGroup>
                </div>
              </header>
              {error ? (
                <Empty className="min-h-80 rounded-xl border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <IconFileDescription />
                    </EmptyMedia>
                    <EmptyTitle>{t("No pude cargar documentos")}</EmptyTitle>
                    <EmptyDescription>
                      {error instanceof Error
                        ? error.message
                        : t("Error inesperado.")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : isDocumentsLoading ? (
                <DocumentGridSkeleton />
              ) : visibleDocuments.length ? (
                <>
                  <ul
                    className="grid auto-rows-fr grid-cols-2 gap-4 p-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
                    onClick={() => setSelectedDocumentId(null)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setSelectedDocumentId(null);
                      }
                    }}
                    tabIndex={-1}
                  >
                    {visibleDocuments.map((document) => {
                      const isSelected = selectedDocumentId === document.id;
                      const isProcessing = isDocumentProcessing(document);

                      return (
                        <li className="min-w-0" key={document.id}>
                          <HoverCard>
                            <ContextMenu>
                              <ContextMenuTrigger
                                render={
                                  <HoverCardTrigger
                                    closeDelay={150}
                                    delay={1000}
                                    render={
                                      <button
                                        className={cn(
                                          "group flex h-full w-full flex-col rounded-lg p-2",
                                          isProcessing &&
                                            "cursor-not-allowed opacity-70",
                                          isSelected
                                            ? "bg-muted ring-1 ring-ring/40"
                                            : "hover:bg-muted/60 focus-visible:bg-muted/60",
                                        )}
                                        disabled={isProcessing}
                                        onPointerDown={
                                          persistFolderListScrollPosition
                                        }
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          if (isProcessing) {
                                            return;
                                          }
                                          setSelectedDocumentId(
                                            isSelected ? null : document.id,
                                          );
                                        }}
                                        onDoubleClick={() => {
                                          if (!isProcessing) {
                                            navigateWithinWorkspace(
                                              documentHref(
                                                orgSlug,
                                                document,
                                                currentLocale,
                                              ),
                                            );
                                          }
                                        }}
                                        type="button"
                                      />
                                    }
                                  />
                                }
                              >
                                <span className="relative flex h-[150px] w-full items-center justify-center overflow-hidden">
                                  <DocumentPreviewAsset
                                    className="rounded-sm"
                                    document={document}
                                    orgSlug={orgSlug}
                                    size="grid"
                                  />
                                </span>
                                <span className="mt-2 min-h-[3rem] break-words line-clamp-2 text-xs leading-snug">
                                  {documentDisplayName(document)}
                                </span>
                              </ContextMenuTrigger>
                              <ContextMenuContent>
                                <ContextMenuGroup>
                                  <ContextMenuItem
                                    disabled={isProcessing}
                                    onClick={() =>
                                      navigateWithinWorkspace(
                                        documentHref(
                                          orgSlug,
                                          document,
                                          currentLocale,
                                        ),
                                      )
                                    }
                                  >
                                    <IconFileDescription />
                                    {t("Ver")}
                                  </ContextMenuItem>
                                  <ContextMenuItem
                                    disabled={isProcessing}
                                    onClick={() => openShareDocument(document)}
                                  >
                                    <IconShare />
                                    {t("Compartir")}
                                  </ContextMenuItem>
                                  <ContextMenuItem
                                    disabled={isProcessing}
                                    onClick={() => toggleFavorite(document)}
                                  >
                                    {document.isFavorite ? (
                                      <IconStarFilled />
                                    ) : (
                                      <IconStar />
                                    )}
                                    {document.isFavorite
                                      ? t("Quitar favorito")
                                      : t("Favorito")}
                                  </ContextMenuItem>
                                  <ContextMenuItem
                                    disabled={isProcessing}
                                    onClick={() => openMoveDocument(document)}
                                  >
                                    <IconFolder />
                                    {t("Mover")}
                                  </ContextMenuItem>
                                  <ContextMenuItem
                                    disabled={
                                      !document.allowDownload || isProcessing
                                    }
                                    onClick={() => downloadDocument(document)}
                                  >
                                    <IconDownload />
                                    {t("Descargar")}
                                  </ContextMenuItem>
                                </ContextMenuGroup>
                              </ContextMenuContent>
                            </ContextMenu>
                            <HoverCardContent align="start" side="right">
                              <div className="flex flex-col gap-2">
                                <div>
                                  <p className="font-medium">
                                    {document.title}
                                  </p>
                                  <p className="line-clamp-3 text-muted-foreground">
                                    {document.description ||
                                      t("Sin descripción")}
                                  </p>
                                </div>
                                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                                  <dt className="text-muted-foreground">
                                    {t("Tipo")}
                                  </dt>
                                  <dd>{documentExtension(document)}</dd>
                                  <dt className="text-muted-foreground">
                                    {t("Subido")}
                                  </dt>
                                  <dd>
                                    {formatDate(
                                      document.createdAt,
                                      currentLocale,
                                      t,
                                    )}
                                  </dd>
                                  <dt className="text-muted-foreground">
                                    {t("Peso")}
                                  </dt>
                                  <dd>
                                    {formatFileSize(
                                      document.fileSizeBytes,
                                      currentLocale,
                                      t,
                                    )}
                                  </dd>
                                  <dt className="text-muted-foreground">
                                    {t("Páginas")}
                                  </dt>
                                  <dd>{document.pages}</dd>
                                </dl>
                              </div>
                            </HoverCardContent>
                          </HoverCard>
                        </li>
                      );
                    })}
                  </ul>
                  <div
                    aria-hidden="true"
                    className="flex h-16 items-center justify-center"
                    ref={documentLoadMoreRef}
                  >
                    {isFetchingNextPage ? (
                      <Skeleton className="h-6 w-32 rounded-full" />
                    ) : null}
                  </div>
                </>
              ) : (
                <Empty className="min-h-80 rounded-xl">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <IconFileDescription />
                    </EmptyMedia>
                    <EmptyTitle>{t("Sin documentos")}</EmptyTitle>
                    <EmptyDescription>
                      {t("Esta vista todavía no tiene documentos.")}
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      onClick={() =>
                        window.dispatchEvent(new Event("docusai:upload-pdf"))
                      }
                      size="sm"
                    >
                      <IconFileContent data-icon="inline-start" />
                      {t("Agregar documento")}
                    </Button>
                  </EmptyContent>
                </Empty>
              )}
            </section>
          )}
        </ScrollArea>
      </main>

      {documentToShare ? (
        <DocumentShareDialog
          document={documentToShare}
          onOpenChange={(open) => {
            if (!open) {
              setDocumentToShare(null);
            }
          }}
          open={Boolean(documentToShare)}
          orgSlug={orgSlug}
        />
      ) : null}

      <Dialog
        open={isMoveDialogOpen}
        onOpenChange={(open) => {
          setIsMoveDialogOpen(open);

          if (!open) {
            setDocumentToMove(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Mover documento")}</DialogTitle>
            <DialogDescription>
              {t("Selecciona la carpeta donde debe vivir este documento.")}
            </DialogDescription>
          </DialogHeader>
          <NativeSelect
            className="w-full"
            onChange={(event) => setMoveFolderId(event.target.value)}
            value={moveFolderId}
          >
            <NativeSelectOption value="__all__">
              {t("Todos")}
            </NativeSelectOption>
            {folders.map((folder) => (
              <NativeSelectOption key={folder.id} value={folder.id}>
                {folder.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <DialogFooter>
            <Button
              disabled={updateDocumentMutation.isPending}
              onClick={submitMoveDocument}
            >
              {t("Mover documento")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isRenameFolderOpen} onOpenChange={setIsRenameFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Renombrar carpeta")}</DialogTitle>
            <DialogDescription>
              {t("Cambia el nombre de la carpeta sin mover sus documentos.")}
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            onChange={(event) => setRenameFolderName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                submitRenameFolder();
              }
            }}
            placeholder={t("Nombre de la carpeta")}
            value={renameFolderName}
          />
          <DialogFooter>
            <Button
              disabled={updateFolderMutation.isPending}
              onClick={submitRenameFolder}
            >
              {t("Guardar nombre")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={isDeleteFolderOpen}
        onOpenChange={setIsDeleteFolderOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Eliminar carpeta")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("Esta acción elimina la carpeta con nombre", {
                name: folderAction?.name || t("seleccionada"),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteFolderMutation.isPending}
              onClick={submitDeleteFolder}
              variant="destructive"
            >
              {t("Eliminar carpeta")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
