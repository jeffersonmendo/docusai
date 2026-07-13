import { openai } from "@ai-sdk/openai";
import { generateText } from "ai";

export type ChatIntent =
  | "casual"
  | "workspace_info"
  | "document_qa"
  | "selected_document_qa"
  | "document_action"
  | "folder_action"
  | "unknown";

export type ChatIntentClassification = {
  intent: ChatIntent;
  needsDocumentSearch: boolean;
  needsWorkspaceContext: boolean;
  reason: string;
  requestedDocumentLimit: number | null;
};

const chatIntentSystemPrompt = [
  "You are DocusAI's intent classifier.",
  "Return ONLY valid JSON. No Markdown. No commentary.",
  "Classify the user's message into exactly one intent:",
  "- casual: greetings, thanks, small talk, app capability questions, general assistant questions.",
  "- workspace_info: questions about the user's account, workspace, organization, document inventory, counts, folders, favorites, categories, recent documents, failed/processing documents.",
  "- document_qa: questions that require reading/searching document content across the workspace.",
  "- selected_document_qa: questions about documents explicitly selected by the user.",
  "- document_action: requests to move, favorite, organize, or otherwise change documents.",
  "- folder_action: requests to create, rename, move into, organize by, or delete folders.",
  "- unknown: intent is unclear.",
  "RAG/document search is a tool, not the default.",
  "Set needsDocumentSearch=true only when the user asks about document content and no selected document scope is provided.",
  "A pasted URL or external identifier is usually evidence for document search, not a workspace action, unless the user explicitly asks to create, rename, delete, move, favorite, download, or open something.",
  "Do NOT set needsDocumentSearch=true for casual messages or capability/help questions.",
  "Do NOT set needsDocumentSearch=true for workspace inventory questions; those use workspace context.",
  "Extract requestedDocumentLimit when the user asks for a limited number of documents, such as one document, a few documents, top 3, latest 5, etc. Use null when no limit is requested.",
  "If selectedDocuments=true and the user asks about document content, use selected_document_qa and needsDocumentSearch=false.",
  "Always preserve the user's language only as input context; the JSON keys and enum values must stay in English.",
].join("\n");

const validIntents = new Set<ChatIntent>([
  "casual",
  "workspace_info",
  "document_qa",
  "selected_document_qa",
  "document_action",
  "folder_action",
  "unknown",
]);

function parseJsonObject(text: string) {
  const trimmed = text.trim();
  const lines = trimmed.split("\n");
  const candidate =
    lines[0]?.trim().startsWith("```") && lines.at(-1)?.trim() === "```"
      ? lines.slice(1, -1).join("\n").trim()
      : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Intent classifier did not return valid JSON.");
  }

  return JSON.parse(candidate.slice(start, end + 1)) as Partial<{
    intent: string;
    needsDocumentSearch: boolean;
    needsWorkspaceContext: boolean;
    requestedDocumentLimit: number | null;
    reason: string;
  }>;
}

function normalizeClassification(
  raw: Partial<{
    intent: string;
    needsDocumentSearch: boolean;
    needsWorkspaceContext: boolean;
    requestedDocumentLimit: number | null;
    reason: string;
  }>,
): ChatIntentClassification {
  const intent = validIntents.has(raw.intent as ChatIntent)
    ? (raw.intent as ChatIntent)
    : "unknown";

  return {
    intent,
    needsDocumentSearch:
      intent === "document_qa" && raw.needsDocumentSearch === true,
    needsWorkspaceContext:
      raw.needsWorkspaceContext === true ||
      intent === "workspace_info" ||
      intent === "casual",
    reason:
      typeof raw.reason === "string" && raw.reason.trim()
        ? raw.reason.trim().slice(0, 240)
        : "No classifier reason provided.",
    requestedDocumentLimit:
      typeof raw.requestedDocumentLimit === "number" &&
      Number.isFinite(raw.requestedDocumentLimit)
        ? Math.max(1, Math.min(20, Math.floor(raw.requestedDocumentLimit)))
        : null,
  };
}

export async function classifyChatIntent(input: {
  hasSelectedDocuments: boolean;
  question: string;
}): Promise<ChatIntentClassification> {
  if (input.hasSelectedDocuments) {
    return {
      intent: "selected_document_qa",
      needsDocumentSearch: false,
      needsWorkspaceContext: true,
      requestedDocumentLimit: null,
      reason: "The user selected document scope explicitly.",
    };
  }

  if (!process.env.OPENAI_API_KEY) {
    return {
      intent: "unknown",
      needsDocumentSearch: false,
      needsWorkspaceContext: true,
      requestedDocumentLimit: null,
      reason:
        "OPENAI_API_KEY is not configured; defaulted to no document search.",
    };
  }

  try {
    const { text } = await generateText({
      model: openai(process.env.OPENAI_MODEL || "gpt-5.5"),
      system: chatIntentSystemPrompt,
      prompt: JSON.stringify({
        selectedDocuments: input.hasSelectedDocuments,
        userMessage: input.question,
      }),
    });

    return normalizeClassification(parseJsonObject(text));
  } catch {
    return {
      intent: "unknown",
      needsDocumentSearch: false,
      needsWorkspaceContext: true,
      requestedDocumentLimit: null,
      reason: "Intent classification failed; defaulted to no document search.",
    };
  }
}

export type WorkspaceActionType =
  | "none"
  | "create_folder"
  | "rename_folder"
  | "delete_folder"
  | "move_selected_documents"
  | "bulk_move_documents"
  | "favorite_selected_documents"
  | "deliver_documents"
  | "organize_workspace"
  | "unsupported";

export type WorkspaceActionPlan = {
  action: WorkspaceActionType;
  folderName: string | null;
  oldFolderName: string | null;
  newFolderName: string | null;
  fileType:
    | "pdf"
    | "word"
    | "excel"
    | "powerpoint"
    | "text"
    | "markdown"
    | "csv"
    | "rtf"
    | "image"
    | null;
  reason: string;
};

const validWorkspaceActionTypes = new Set<WorkspaceActionType>([
  "none",
  "create_folder",
  "rename_folder",
  "delete_folder",
  "move_selected_documents",
  "bulk_move_documents",
  "favorite_selected_documents",
  "deliver_documents",
  "organize_workspace",
  "unsupported",
]);

const validWorkspaceFileTypes = new Set([
  "pdf",
  "word",
  "excel",
  "powerpoint",
  "text",
  "markdown",
  "csv",
  "rtf",
  "image",
]);

const workspaceActionSystemPrompt = [
  "You are DocusAI's workspace action planner.",
  "Return ONLY valid JSON. No Markdown. No commentary.",
  "Infer the user's intended workspace action and parameters from natural language.",
  "Supported actions:",
  "- create_folder: create or find a folder. Extract folderName exactly as the intended final folder name.",
  "- rename_folder: rename a folder. Extract oldFolderName when available and newFolderName.",
  "- delete_folder: delete a named folder only. Extract folderName.",
  "- move_selected_documents: move explicitly selected/current documents to folderName.",
  "- bulk_move_documents: move all documents matching a clear filter to folderName. Use fileType when the user says all PDFs, all Word files, all images, etc.",
  "- favorite_selected_documents: mark selected/current documents as favorite.",
  "- deliver_documents: user explicitly asks to open, access, download, get a link to, or receive the current/previously referenced document file(s).",
  "Do NOT use deliver_documents when the user asks for information, details, summary, content, data, explanation, or facts about a document; that is document QA, not a workspace action.",
  "- organize_workspace: broadly organize/classify workspace documents.",
  "- unsupported: user wants an action but parameters are not safe or clear.",
  "- none: no workspace action.",
  "For phrases like 'crea una carpeta nueva que se llame pdf', folderName must be 'pdf', not the whole phrase.",
  "For phrases like 'crea una carpeta pdf y mueve todos los pdf allí', action must be bulk_move_documents, folderName must be 'pdf', fileType must be 'pdf'.",
  "If the user confirms a previous assistant proposal (for example 'yes', 'sí', 'hazlo', 'do it'), recover the proposed action and parameters from recentConversation and return that action. Do not answer with workspace_info for confirmations.",
  "For follow-ups like 'en esa misma carpeta', use the most recently mentioned folder in recentConversation or folders.",
  "Prefer an existing folder name from folders when the user refers to a renamed folder or the same folder.",
  "Never infer document deletion. Document deletion is not supported.",
  "A pasted URL or external identifier is document search evidence, not a folder name. Do not classify bare URLs as folder actions.",
  "JSON shape: { action, folderName, oldFolderName, newFolderName, fileType, reason }.",
  "fileType must be one of pdf, word, excel, powerpoint, text, markdown, csv, rtf, image, or null.",
].join("\n");

const urlPattern = /https?:\/\/\S+|www\.\S+/i;

const explicitWorkspaceActionPattern =
  /\b(create|crea|crear|make|new|nuevo|nueva|rename|renombra|renombrar|delete|elimina|eliminar|remove|borra|borrar|move|mueve|mover|organize|organiza|organizar|favorite|favorito|favorita|download|descarga|descargar|open|abre|abrir|link|enlace)\b/i;

export function containsUrl(value: string) {
  return urlPattern.test(value);
}

export function hasExplicitWorkspaceAction(value: string) {
  return explicitWorkspaceActionPattern.test(value);
}

export function shouldTreatAsDocumentLookup(value: string) {
  return containsUrl(value) && !hasExplicitWorkspaceAction(value);
}

export function shouldSkipWorkspaceActionPlanning(value: string) {
  return shouldTreatAsDocumentLookup(value);
}

function cleanActionText(value: unknown) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 120)
    : null;
}

function normalizeWorkspaceActionPlan(
  raw: Partial<WorkspaceActionPlan>,
): WorkspaceActionPlan {
  const action = validWorkspaceActionTypes.has(
    raw.action as WorkspaceActionType,
  )
    ? (raw.action as WorkspaceActionType)
    : "none";
  const fileType = validWorkspaceFileTypes.has(String(raw.fileType || ""))
    ? (raw.fileType as WorkspaceActionPlan["fileType"])
    : null;

  return {
    action,
    folderName: cleanActionText(raw.folderName),
    oldFolderName: cleanActionText(raw.oldFolderName),
    newFolderName: cleanActionText(raw.newFolderName),
    fileType,
    reason:
      typeof raw.reason === "string" && raw.reason.trim()
        ? raw.reason.trim().slice(0, 240)
        : "No action planner reason provided.",
  };
}

export async function classifyWorkspaceAction(input: {
  documentTypeCounts?: Record<string, number>;
  folders?: string[];
  hasSelectedDocuments: boolean;
  question: string;
  recentMessages?: Array<{ content: string; role: "assistant" | "user" }>;
}): Promise<WorkspaceActionPlan> {
  if (shouldSkipWorkspaceActionPlanning(input.question)) {
    return {
      action: "none",
      folderName: null,
      oldFolderName: null,
      newFolderName: null,
      fileType: null,
      reason: "Bare URL detected; treating it as document lookup evidence.",
    };
  }

  if (!process.env.OPENAI_API_KEY) {
    return {
      action: "none",
      folderName: null,
      oldFolderName: null,
      newFolderName: null,
      fileType: null,
      reason: "OPENAI_API_KEY is not configured; no AI action planning.",
    };
  }

  try {
    const { text } = await generateText({
      model: openai(process.env.OPENAI_MODEL || "gpt-5.5"),
      system: workspaceActionSystemPrompt,
      prompt: JSON.stringify({
        documentTypeCounts: input.documentTypeCounts || {},
        folders: input.folders || [],
        recentConversation: input.recentMessages?.slice(-6) || [],
        selectedDocuments: input.hasSelectedDocuments,
        userMessage: input.question,
      }),
    });

    return normalizeWorkspaceActionPlan(
      parseJsonObject(text) as Partial<WorkspaceActionPlan>,
    );
  } catch {
    return {
      action: "none",
      folderName: null,
      oldFolderName: null,
      newFolderName: null,
      fileType: null,
      reason: "Workspace action planning failed; no AI action planned.",
    };
  }
}

export type WorkspaceQueryKind =
  | "none"
  | "workspace_info"
  | "document_list"
  | "page_totals";

export type WorkspaceQueryPlan = {
  answerMode: "content" | "metadata";
  kind: WorkspaceQueryKind;
  filters: {
    categoryName: string | null;
    fileType: WorkspaceActionPlan["fileType"];
    folderName: string | null;
    isFavorite: boolean | null;
    maxSizeBytes: number | null;
    minSizeBytes: number | null;
    searchTerm: string | null;
    status: "uploading" | "processing" | "ready" | "failed" | null;
    tagName: string | null;
  };
  pageTotalGroupBy: Array<"category" | "createdAt" | "detectedDate" | "tag">;
  sortBy: "createdAt" | "fileSizeBytes";
  sortDirection: "asc" | "desc";
  reason: string;
};

const validWorkspaceQueryKinds = new Set<WorkspaceQueryKind>([
  "none",
  "workspace_info",
  "document_list",
  "page_totals",
]);

const validDocumentStatuses = new Set([
  "uploading",
  "processing",
  "ready",
  "failed",
]);

const validPageTotalGroups = new Set([
  "category",
  "createdAt",
  "detectedDate",
  "tag",
]);

const workspaceQuerySystemPrompt = [
  "You are DocusAI's workspace query planner.",
  "Return ONLY valid JSON. No Markdown. No commentary.",
  "Infer whether the user asks for workspace information, a document list, page totals, or no workspace query.",
  "Use natural language understanding across languages; do not rely on keywords.",
  "Kinds:",
  "- workspace_info: counts, inventory summary, folders overview, workspace state.",
  "- document_list: list/show/find documents by metadata filters such as type, folder, category, status, favorite, tag, size, text metadata.",
  "- page_totals: total/count/sum/group pages in documents.",
  "- none: no workspace query.",
  "Return filters with null when not requested.",
  "Set answerMode=content when the user wants to find/open/inspect a specific document and likely expects what the document contains.",
  "Set answerMode=metadata when the user asks for document metadata, file type, weight/size, upload date, page count, status, lists, counts, inventory, or organization facts.",
  "fileType must be pdf, word, excel, powerpoint, text, markdown, csv, rtf, image, or null.",
  "status must be uploading, processing, ready, failed, or null.",
  "sortBy must be createdAt or fileSizeBytes. sortDirection must be asc or desc.",
  "pageTotalGroupBy may include category, createdAt, detectedDate, tag.",
  "JSON shape: { answerMode, kind, filters: { categoryName, fileType, folderName, isFavorite, maxSizeBytes, minSizeBytes, searchTerm, status, tagName }, pageTotalGroupBy, sortBy, sortDirection, reason }.",
].join("\n");

function cleanQueryText(value: unknown) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 120)
    : null;
}

function cleanNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : null;
}

function normalizeWorkspaceQueryPlan(
  raw: Partial<WorkspaceQueryPlan>,
): WorkspaceQueryPlan {
  const kind = validWorkspaceQueryKinds.has(raw.kind as WorkspaceQueryKind)
    ? (raw.kind as WorkspaceQueryKind)
    : "none";
  const rawFilters = (raw.filters || {}) as Partial<
    WorkspaceQueryPlan["filters"]
  >;
  const fileType: WorkspaceQueryPlan["filters"]["fileType"] =
    validWorkspaceFileTypes.has(String(rawFilters.fileType || "")) &&
    rawFilters.fileType
      ? rawFilters.fileType
      : null;
  const status: WorkspaceQueryPlan["filters"]["status"] =
    validDocumentStatuses.has(String(rawFilters.status || "")) &&
    rawFilters.status
      ? rawFilters.status
      : null;
  const sortBy = raw.sortBy === "fileSizeBytes" ? "fileSizeBytes" : "createdAt";
  const sortDirection = raw.sortDirection === "asc" ? "asc" : "desc";
  const pageTotalGroupBy = Array.isArray(raw.pageTotalGroupBy)
    ? raw.pageTotalGroupBy.filter((group) => validPageTotalGroups.has(group))
    : [];

  return {
    answerMode: raw.answerMode === "content" ? "content" : "metadata",
    kind,
    filters: {
      categoryName: cleanQueryText(rawFilters.categoryName),
      fileType,
      folderName: cleanQueryText(rawFilters.folderName),
      isFavorite:
        typeof rawFilters.isFavorite === "boolean"
          ? rawFilters.isFavorite
          : null,
      maxSizeBytes: cleanNumber(rawFilters.maxSizeBytes),
      minSizeBytes: cleanNumber(rawFilters.minSizeBytes),
      searchTerm: cleanQueryText(rawFilters.searchTerm),
      status,
      tagName: cleanQueryText(rawFilters.tagName),
    },
    pageTotalGroupBy,
    sortBy,
    sortDirection,
    reason:
      typeof raw.reason === "string" && raw.reason.trim()
        ? raw.reason.trim().slice(0, 240)
        : "No query planner reason provided.",
  };
}

export async function classifyWorkspaceQuery(input: {
  question: string;
}): Promise<WorkspaceQueryPlan> {
  if (!process.env.OPENAI_API_KEY) {
    return {
      answerMode: "metadata",
      kind: "none",
      filters: {
        categoryName: null,
        fileType: null,
        folderName: null,
        isFavorite: null,
        maxSizeBytes: null,
        minSizeBytes: null,
        searchTerm: null,
        status: null,
        tagName: null,
      },
      pageTotalGroupBy: [],
      sortBy: "createdAt",
      sortDirection: "desc",
      reason: "OPENAI_API_KEY is not configured; no AI query planning.",
    };
  }

  try {
    const { text } = await generateText({
      model: openai(process.env.OPENAI_MODEL || "gpt-5.5"),
      system: workspaceQuerySystemPrompt,
      prompt: JSON.stringify({ userMessage: input.question }),
    });

    return normalizeWorkspaceQueryPlan(
      parseJsonObject(text) as Partial<WorkspaceQueryPlan>,
    );
  } catch {
    return {
      answerMode: "metadata",
      kind: "none",
      filters: {
        categoryName: null,
        fileType: null,
        folderName: null,
        isFavorite: null,
        maxSizeBytes: null,
        minSizeBytes: null,
        searchTerm: null,
        status: null,
        tagName: null,
      },
      pageTotalGroupBy: [],
      sortBy: "createdAt",
      sortDirection: "desc",
      reason: "Workspace query planning failed; no AI query planned.",
    };
  }
}

export function shouldAnswerDocumentListFromContent(input: {
  documentCount: number;
  isExplicitInventoryQuery: boolean;
  searchTerm: string | null;
  usableDocumentCount: number;
}) {
  if (
    input.documentCount === 0 ||
    input.documentCount > 3 ||
    input.usableDocumentCount === 0 ||
    !input.searchTerm
  ) {
    return false;
  }

  return !input.isExplicitInventoryQuery;
}
