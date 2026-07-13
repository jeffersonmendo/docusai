import { openai } from "@ai-sdk/openai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createTextStreamResponse, stepCountIs, streamText, tool } from "ai";
import { z } from "zod";

import {
  buildDocumentEvidenceText,
  filterDocumentsByEvidenceFields,
  isUsableDocumentEvidence,
  retrieveDocumentsForQuestion,
} from "./document-retrieval";
import { createEmbedding } from "./embeddings";
import type { DocusDocumentRecord } from "./schemas";
import {
  createSupabaseFolder,
  type DocusFolderRecord,
  updateSupabaseDocument,
} from "./supabase-store";
import {
  buildWorkspaceContext,
  formatWorkspaceContextForPrompt,
} from "./workspace-context";
import { workspacePolicyPrompt } from "./workspace-policy";

const MAX_TOOL_DOCUMENTS = 5;
const MIN_VECTOR_SIMILARITY = 0.45;

type MatchChunkRow = {
  id: string;
  document_id: string;
  page_number: number;
  content: string;
  similarity: number;
};

export type DocusaiToolChatResult = {
  getUsedDocuments: () => DocusDocumentRecord[];
  headers: Headers;
  stream: ReadableStream<string>;
};

type ToolDocument = {
  id: string;
  title: string;
  folderId: string | null;
  fileType: DocusDocumentRecord["fileType"];
  status: DocusDocumentRecord["status"];
  pages: number;
  sizeBytes: number | null | undefined;
  createdAt: string;
  openUrl: string;
  downloadUrl: string;
  evidence?: string;
};

function uniqueDocumentsById(documents: DocusDocumentRecord[]) {
  const unique = new Map<string, DocusDocumentRecord>();

  for (const document of documents) {
    unique.set(document.id, document);
  }

  return Array.from(unique.values());
}

function documentUrl(input: {
  appOrigin: string;
  document: DocusDocumentRecord;
  locale: string;
  orgSlug: string | null;
}) {
  const folderId = input.document.folderId || "root";
  const pathname = input.orgSlug
    ? `/${input.locale}/${input.orgSlug}/documents/${folderId}/${input.document.id}`
    : `/${input.locale}/documents/${folderId}/${input.document.id}`;

  return new URL(pathname, input.appOrigin).toString();
}

function downloadUrl(input: {
  appOrigin: string;
  document: DocusDocumentRecord;
  orgSlug: string | null;
}) {
  const pathname = `/api/documents/${input.document.id}/download`;
  const url = new URL(pathname, input.appOrigin);

  if (input.orgSlug) {
    url.searchParams.set("orgSlug", input.orgSlug);
  }

  return url.toString();
}

function toToolDocument(input: {
  document: DocusDocumentRecord;
  includeEvidence?: boolean;
  appOrigin: string;
  locale: string;
  orgSlug: string | null;
}): ToolDocument {
  return {
    id: input.document.id,
    title: input.document.title,
    folderId: input.document.folderId,
    fileType: input.document.fileType,
    status: input.document.status,
    pages: input.document.pages,
    sizeBytes: input.document.fileSizeBytes,
    createdAt: input.document.createdAt,
    openUrl: documentUrl({
      appOrigin: input.appOrigin,
      document: input.document,
      locale: input.locale,
      orgSlug: input.orgSlug,
    }),
    downloadUrl: downloadUrl({
      appOrigin: input.appOrigin,
      document: input.document,
      orgSlug: input.orgSlug,
    }),
    evidence: input.includeEvidence
      ? buildDocumentEvidenceText(input.document).slice(0, 8000)
      : undefined,
  };
}

function findOrCreateFolder(input: {
  folders: DocusFolderRecord[];
  folderName: string;
  organizationId: string;
  supabase: SupabaseClient;
  userId: string;
}) {
  const normalizedName = input.folderName.trim().toLowerCase();
  const existing = input.folders.find(
    (folder) => folder.name.trim().toLowerCase() === normalizedName,
  );

  if (existing) {
    return Promise.resolve(existing);
  }

  return createSupabaseFolder({
    supabase: input.supabase,
    organizationId: input.organizationId,
    userId: input.userId,
    name: input.folderName.trim(),
  });
}

export function streamDocusaiToolChat(input: {
  allDocuments: DocusDocumentRecord[];
  appOrigin: string;
  folders: DocusFolderRecord[];
  locale: string;
  orgSlug: string | null;
  organizationId: string;
  question: string;
  selectedDocumentIds: string[];
  sessionId: string;
  supabase: SupabaseClient;
  userId: string;
}) {
  const usedDocuments = new Map<string, DocusDocumentRecord>();
  const selectedDocuments = input.allDocuments.filter((document) =>
    input.selectedDocumentIds.includes(document.id),
  );

  const rememberDocuments = (documents: DocusDocumentRecord[]) => {
    for (const document of documents) {
      usedDocuments.set(document.id, document);
    }
  };

  const tools = {
    searchDocuments: tool({
      description:
        "Search the user's DocusAI documents by content, metadata, URLs, numbers, names, document codes, or natural-language clues. Use this for pasted URLs or identifiers unless the user explicitly asks to change workspace state.",
      inputSchema: z.object({
        query: z.string().min(1).describe("The exact search question or clue."),
        limit: z.number().int().min(1).max(8).default(MAX_TOOL_DOCUMENTS),
      }),
      execute: async ({ query, limit }) => {
        const usableDocuments = input.allDocuments.filter(
          isUsableDocumentEvidence,
        );
        const embedding = await createEmbedding(query);
        const { data, error } = await input.supabase.rpc(
          "match_document_chunks",
          {
            query_embedding: embedding,
            match_organization_id: input.organizationId,
            match_count: 8,
          },
        );

        if (error) {
          throw new Error(error.message);
        }

        const rows = ((data || []) as MatchChunkRow[]).filter((chunk) => {
          const document = usableDocuments.find(
            (item) => item.id === chunk.document_id,
          );

          return Boolean(document) && chunk.similarity >= MIN_VECTOR_SIMILARITY;
        });
        const vectorDocuments = uniqueDocumentsById(
          rows
            .map((row) =>
              usableDocuments.find(
                (document) => document.id === row.document_id,
              ),
            )
            .filter((document): document is DocusDocumentRecord =>
              Boolean(document),
            ),
        );
        const documents = retrieveDocumentsForQuestion({
          allDocuments: input.allDocuments,
          explicitDocuments: [],
          folders: input.folders,
          maxDocuments: limit,
          plan: null,
          question: query,
          vectorDocuments,
        });

        rememberDocuments(documents);

        return {
          documents: documents.map((document) =>
            toToolDocument({
              appOrigin: input.appOrigin,
              document,
              includeEvidence: true,
              locale: input.locale,
              orgSlug: input.orgSlug,
            }),
          ),
        };
      },
    }),
    readSelectedDocuments: tool({
      description:
        "Read the documents explicitly selected by the user in the chat UI. Use this first when selected documents exist and the user asks about their content.",
      inputSchema: z.object({}),
      execute: async () => {
        const documents = selectedDocuments.filter(isUsableDocumentEvidence);

        rememberDocuments(documents);

        return {
          documents: documents.map((document) =>
            toToolDocument({
              appOrigin: input.appOrigin,
              document,
              includeEvidence: true,
              locale: input.locale,
              orgSlug: input.orgSlug,
            }),
          ),
        };
      },
    }),
    listDocuments: tool({
      description:
        "List/filter documents by metadata such as title, folder, category, tag, file type, status, favorite, size, or upload date. Do not use this for detailed content questions; use searchDocuments instead.",
      inputSchema: z.object({
        searchTerm: z.string().nullable().default(null),
        folderName: z.string().nullable().default(null),
        categoryName: z.string().nullable().default(null),
        tagName: z.string().nullable().default(null),
        fileType: z
          .enum([
            "pdf",
            "word",
            "excel",
            "powerpoint",
            "text",
            "markdown",
            "csv",
            "rtf",
            "image",
          ])
          .nullable()
          .default(null),
        status: z
          .enum(["uploading", "processing", "ready", "failed"])
          .nullable()
          .default(null),
        isFavorite: z.boolean().nullable().default(null),
        limit: z.number().int().min(1).max(20).default(10),
      }),
      execute: async (filters) => {
        const documents = filterDocumentsByEvidenceFields({
          documents: input.allDocuments,
          filters: {
            categoryName: filters.categoryName,
            fileType: filters.fileType,
            folderName: filters.folderName,
            isFavorite: filters.isFavorite,
            maxSizeBytes: null,
            minSizeBytes: null,
            searchTerm: filters.searchTerm,
            status: filters.status,
            tagName: filters.tagName,
          },
          folders: input.folders,
        }).slice(0, filters.limit);

        rememberDocuments(documents);

        return {
          documents: documents.map((document) =>
            toToolDocument({
              appOrigin: input.appOrigin,
              document,
              locale: input.locale,
              orgSlug: input.orgSlug,
            }),
          ),
        };
      },
    }),
    getWorkspaceInfo: tool({
      description:
        "Get workspace inventory facts: document counts, folders, file types, favorites, statuses, and high-level organization context.",
      inputSchema: z.object({}),
      execute: async () => {
        const context = await buildWorkspaceContext({
          documents: input.allDocuments,
          folders: input.folders,
          organizationId: input.organizationId,
          supabase: input.supabase,
          userId: input.userId,
        });

        return { workspace: formatWorkspaceContextForPrompt(context) };
      },
    }),
    getDocumentMetadata: tool({
      description:
        "Return metadata for known document IDs: title, type, status, folder, size, pages, upload date, category, tags, summary, language, and document date. Use this when the user asks for metadata/properties/details like size, pages, type, upload date, or status. Do not use it for full content; use searchDocuments/readSelectedDocuments for content.",
      inputSchema: z.object({
        documentIds: z.array(z.string()).min(1),
      }),
      execute: async ({ documentIds }) => {
        const documents = input.allDocuments.filter((document) =>
          documentIds.includes(document.id),
        );

        rememberDocuments(documents);

        return {
          documents: documents.map((document) => ({
            ...toToolDocument({
              appOrigin: input.appOrigin,
              document,
              locale: input.locale,
              orgSlug: input.orgSlug,
            }),
            category: document.category,
            tags: document.tags,
            description: document.description,
            summary: document.aiSummary,
            detectedLanguage: document.detectedLanguage,
            detectedDate: document.detectedDate,
            originalFileName: document.originalFileName,
            mimeType: document.mimeType,
            fileExtension: document.fileExtension,
            isFavorite: document.isFavorite,
            allowDownload: document.allowDownload,
            createdAt: document.createdAt,
            updatedAt: document.updatedAt,
          })),
        };
      },
    }),
    getDocumentLinks: tool({
      description:
        "Return open/download links for known document IDs. Use ONLY when the user explicitly asks to open, access, download, get a link to, or receive document files. Do not call this just because documents were found; the UI already shows document actions in the used-documents panel.",
      inputSchema: z.object({
        documentIds: z.array(z.string()).min(1),
      }),
      execute: async ({ documentIds }) => {
        const documents = input.allDocuments.filter((document) =>
          documentIds.includes(document.id),
        );

        rememberDocuments(documents);

        return {
          documents: documents.map((document) =>
            toToolDocument({
              appOrigin: input.appOrigin,
              document,
              locale: input.locale,
              orgSlug: input.orgSlug,
            }),
          ),
        };
      },
    }),
    createFolder: tool({
      description:
        "Create a folder only when the user explicitly asks to create a folder and provides a clear folder name.",
      inputSchema: z.object({ folderName: z.string().min(1).max(120) }),
      execute: async ({ folderName }) => {
        const folder = await findOrCreateFolder({
          folders: input.folders,
          folderName,
          organizationId: input.organizationId,
          supabase: input.supabase,
          userId: input.userId,
        });

        return { folder };
      },
    }),
    moveSelectedDocuments: tool({
      description:
        "Move documents explicitly selected in the chat UI to a folder. Never call this when no document is selected.",
      inputSchema: z.object({ folderName: z.string().min(1).max(120) }),
      execute: async ({ folderName }) => {
        if (!selectedDocuments.length) {
          return {
            moved: 0,
            reason:
              "No documents were explicitly selected. Ask the user to select documents first.",
          };
        }

        const folder = await findOrCreateFolder({
          folders: input.folders,
          folderName,
          organizationId: input.organizationId,
          supabase: input.supabase,
          userId: input.userId,
        });

        await Promise.all(
          selectedDocuments.map((document) =>
            updateSupabaseDocument({
              supabase: input.supabase,
              documentId: document.id,
              organizationId: input.organizationId,
              folderId: folder.id,
            }),
          ),
        );
        rememberDocuments(selectedDocuments);

        return {
          folder,
          moved: selectedDocuments.length,
          documents: selectedDocuments.map((document) =>
            toToolDocument({
              appOrigin: input.appOrigin,
              document,
              locale: input.locale,
              orgSlug: input.orgSlug,
            }),
          ),
        };
      },
    }),
    favoriteSelectedDocuments: tool({
      description:
        "Mark explicitly selected documents as favorites. Never call this when no document is selected.",
      inputSchema: z.object({}),
      execute: async () => {
        if (!selectedDocuments.length) {
          return {
            favorited: 0,
            reason:
              "No documents were explicitly selected. Ask the user to select documents first.",
          };
        }

        await Promise.all(
          selectedDocuments.map((document) =>
            updateSupabaseDocument({
              supabase: input.supabase,
              documentId: document.id,
              organizationId: input.organizationId,
              isFavorite: true,
            }),
          ),
        );
        rememberDocuments(selectedDocuments);

        return {
          favorited: selectedDocuments.length,
          documents: selectedDocuments.map((document) =>
            toToolDocument({
              appOrigin: input.appOrigin,
              document,
              locale: input.locale,
              orgSlug: input.orgSlug,
            }),
          ),
        };
      },
    }),
  };

  const selectedContext = selectedDocuments.length
    ? `\nSelected document IDs: ${selectedDocuments.map((document) => document.id).join(", ")}`
    : "\nNo documents are explicitly selected.";
  const folderContext = input.folders.length
    ? `\nExisting folders: ${input.folders.map((folder) => `${folder.name} (${folder.id})`).join(", ")}`
    : "\nNo existing folders.";

  const result = streamText({
    model: openai(process.env.OPENAI_MODEL || "gpt-5.5"),
    stopWhen: stepCountIs(6),
    tools,
    system: [
      "You are DocusAI, a document workspace assistant.",
      workspacePolicyPrompt,
      "Use tools to inspect real workspace data before answering document/workspace questions.",
      "For pasted URLs, identifiers, numbers, names, and document clues, call searchDocuments. Do not treat a bare URL as a folder/action request.",
      "For document content questions, call searchDocuments or readSelectedDocuments, then answer from tool results only.",
      "For metadata/list/count questions, call listDocuments, getDocumentMetadata, or getWorkspaceInfo. Metadata questions should not require reading full document content unless the user asks content facts.",
      "For open/download/link requests, search/list first if needed, then use getDocumentLinks. Do not include open/download links unless the user explicitly asks for them.",
      "For workspace mutations, call only the matching explicit tool. Never invent IDs. Never claim an action happened unless a tool result confirms it.",
      "Always mention the documents you used when document tools return documents. Do not dump metadata unless the user asks for metadata.",
      "Do NOT add sections like 'Acciones disponibles', 'Abrir documento', or 'Descargar documento' after normal answers. The UI already shows document actions in the used-documents panel.",
      "Answer in the same language as the user.",
      selectedContext,
      folderContext,
    ].join("\n"),
    prompt: input.question,
  });

  const textStream = result.textStream;
  const headers = new Headers();

  headers.set("x-docusai-session-id", input.sessionId);

  return {
    getUsedDocuments: () => Array.from(usedDocuments.values()),
    headers,
    stream: textStream.pipeThrough(
      new TransformStream<string, string>({
        flush() {
          const documents = Array.from(usedDocuments.values());
          headers.set(
            "x-docusai-related-document-ids",
            encodeURIComponent(JSON.stringify(documents.map((d) => d.id))),
          );
          headers.set(
            "x-docusai-document-search-mode",
            documents.length ? "tool-searched" : "tool-skipped",
          );
        },
        transform(chunk, controller) {
          controller.enqueue(chunk);
        },
      }),
    ),
  } satisfies DocusaiToolChatResult;
}

export function createDocusaiToolChatResponse(result: DocusaiToolChatResult) {
  return createTextStreamResponse({
    headers: result.headers,
    stream: result.stream,
  });
}
