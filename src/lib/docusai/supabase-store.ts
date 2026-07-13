import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  DocusChatMessage,
  DocusChatSession,
  DocusDocumentCode,
  DocusDocumentRecord,
  DocusSidebarChatSession,
  DocusSidebarFavoriteDocument,
  DocusSidebarRecentDocument,
} from "./schemas";

type SupabaseDocumentPageCountRow = {
  page_number?: number | null;
};

export const DOCUMENT_LIST_SELECT = `
  id,
  organization_id,
  folder_id,
  uploaded_by,
  title,
  description,
  category,
  tags,
  status,
  visibility,
  file_type,
  original_file_name,
  original_file_path,
  processed_file_path,
  thumbnail_path,
  mime_type,
  file_extension,
  file_size_bytes,
  content_hash,
  detected_language,
  user_notes,
  extracted_text_character_count,
  ai_summary,
  detected_date,
  allow_download,
  is_favorite,
  created_at,
  updated_at,
  last_opened_at,
  last_asked_at,
  processing_version,
  ocr_model,
  metadata_model,
  embedding_model,
  processing_error,
  processing_instructions,
  processing_stage,
  retry_count,
  processing_started_at,
  metadata_generated_at,
  embeddings_generated_at,
  document_pages(page_number)
`;

export const DOCUMENT_DETAIL_SELECT = `
  ${DOCUMENT_LIST_SELECT},
  ai_context
`;

export const DOCUMENT_WITH_CONTENT_SELECT = `
  ${DOCUMENT_DETAIL_SELECT},
  extracted_text
`;

export const DOCUMENT_CONTENT_SELECT = `
  id,
  organization_id,
  extracted_text,
  extracted_text_character_count,
  document_pages(page_number, text)
`;

type SupabaseDocumentRow = {
  id: string;
  organization_id: string;
  folder_id: string | null;
  uploaded_by: string | null;
  title: string;
  description: string;
  category: string;
  tags: string[];
  status: DocusDocumentRecord["status"];
  visibility: DocusDocumentRecord["visibility"];
  file_type: DocusDocumentRecord["fileType"];
  original_file_name?: string | null;
  original_file_path: string;
  processed_file_path: string | null;
  thumbnail_path: string | null;
  mime_type?: string | null;
  file_extension?: string | null;
  file_size_bytes?: number | null;
  content_hash?: string | null;
  detected_language?: string | null;
  user_notes?: string | null;
  extracted_text?: string | null;
  extracted_text_character_count?: number | null;
  ai_summary?: string | null;
  ai_context?: string | null;
  detected_date: string | null;
  allow_download: boolean;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
  last_opened_at?: string | null;
  last_asked_at?: string | null;
  processing_version?: string | null;
  ocr_model?: string | null;
  metadata_model?: string | null;
  embedding_model?: string | null;
  processing_error?: string | null;
  processing_instructions?: Record<string, unknown> | null;
  processing_stage?: string | null;
  retry_count?: number | null;
  processing_started_at?: string | null;
  metadata_generated_at?: string | null;
  embeddings_generated_at?: string | null;
  document_pages?: SupabaseDocumentPageCountRow[] | null;
};

type SupabaseMessageReferenceRow = {
  document_id: string;
  page_number: number;
  relevance_score: number;
};

type SupabaseMessageRow = {
  id: string;
  session_id: string;
  organization_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  message_document_references?: SupabaseMessageReferenceRow[];
};

type SupabaseSessionRow = {
  id: string;
  organization_id: string;
  title: string;
  description: string;
  created_at: string;
};

type SupabaseDocumentCodeRow = {
  id: string;
  organization_id: string;
  document_id: string;
  page_number: number;
  format: string;
  kind: string;
  raw_value: string;
  bounding_box?: Record<string, unknown> | null;
  confidence?: number | null;
  image_path?: string | null;
  created_at: string;
};

function mapDocumentCode(row: SupabaseDocumentCodeRow): DocusDocumentCode {
  return {
    id: row.id,
    organizationId: row.organization_id,
    documentId: row.document_id,
    pageNumber: row.page_number,
    format: row.format,
    kind: row.kind,
    rawValue: row.raw_value,
    boundingBox: row.bounding_box || null,
    confidence: row.confidence ?? null,
    imagePath: row.image_path || null,
    createdAt: row.created_at,
  };
}

function getDocumentPagesCount(
  row: SupabaseDocumentRow,
  explicitPageCount?: number,
) {
  if (explicitPageCount && explicitPageCount > 0) {
    return explicitPageCount;
  }

  const pageNumbers = (row.document_pages || [])
    .map((page) => page.page_number)
    .filter((page): page is number => typeof page === "number" && page > 0);

  if (!pageNumbers.length) {
    return 1;
  }

  return Math.max(...pageNumbers);
}

export function mapDocument(
  row: SupabaseDocumentRow,
  options: { pageCount?: number } = {},
): DocusDocumentRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    folderId: row.folder_id,
    uploadedBy: row.uploaded_by || "unknown",
    title: row.title,
    description: row.description,
    category: row.category,
    tags: row.tags || [],
    status: row.status,
    visibility: row.visibility,
    fileType: row.file_type,
    originalFileName: row.original_file_name || null,
    originalFilePath: row.original_file_path,
    processedFilePath: row.processed_file_path,
    thumbnailPath: row.thumbnail_path,
    mimeType: row.mime_type || null,
    fileExtension: row.file_extension || null,
    fileSizeBytes: row.file_size_bytes ?? null,
    contentHash: row.content_hash || null,
    detectedLanguage: row.detected_language || null,
    userNotes: row.user_notes || null,
    extractedText: row.extracted_text || "",
    extractedTextCharacterCount:
      row.extracted_text_character_count ?? row.extracted_text?.length ?? 0,
    aiSummary: row.ai_summary || "",
    aiContext: row.ai_context || null,
    detectedDate: row.detected_date,
    allowDownload: row.allow_download,
    isFavorite: row.is_favorite,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastOpenedAt: row.last_opened_at || null,
    lastAskedAt: row.last_asked_at || null,
    processingVersion: row.processing_version || null,
    ocrModel: row.ocr_model || null,
    metadataModel: row.metadata_model || null,
    embeddingModel: row.embedding_model || null,
    pages: getDocumentPagesCount(row, options.pageCount),
    processingError: row.processing_error || null,
    processingInstructions: row.processing_instructions || undefined,
    processingStage:
      (row.processing_stage as DocusDocumentRecord["processingStage"]) ||
      undefined,
    retryCount: row.retry_count ?? undefined,
    processingStartedAt: row.processing_started_at || null,
    metadataGeneratedAt: row.metadata_generated_at || null,
    embeddingsGeneratedAt: row.embeddings_generated_at || null,
  };
}

function mapMessage(message: SupabaseMessageRow): DocusChatMessage {
  return {
    id: message.id,
    sessionId: message.session_id,
    organizationId: message.organization_id,
    role: message.role,
    content: message.content,
    createdAt: message.created_at,
    references: (message.message_document_references || []).map(
      (reference) => ({
        documentId: reference.document_id,
        page: reference.page_number,
        relevanceScore: reference.relevance_score,
      }),
    ),
  };
}

export async function getCurrentUserAndOrganization(
  supabase: SupabaseClient,
  options?: { organizationSlug?: string | null },
) {
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    return null;
  }

  let query = supabase
    .from("organization_members")
    .select(
      options?.organizationSlug
        ? "organization_id, organizations!inner(id, name, slug, plan)"
        : "organization_id, organizations(id, name, slug, plan)",
    )
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(1);

  if (options?.organizationSlug) {
    query = query.eq("organizations.slug", options.organizationSlug);
  }

  const { data: membership } = await query.maybeSingle();

  if (!membership?.organization_id) {
    return { userId, organizationId: null, organizationSlug: null };
  }

  const organization = Array.isArray(membership.organizations)
    ? membership.organizations[0]
    : membership.organizations;

  return {
    userId,
    organizationId: membership.organization_id as string,
    organizationSlug: organization?.slug || options?.organizationSlug || null,
  };
}

export function getOrganizationSlugFromRequest(request: Request) {
  const headerSlug = request.headers.get("x-docusai-org-slug")?.trim();

  if (headerSlug) {
    return headerSlug;
  }

  const url = new URL(request.url);
  const querySlug = url.searchParams.get("orgSlug")?.trim();

  return querySlug || null;
}

export async function updateSupabaseDocument(input: {
  documentId: string;
  folderId?: string | null;
  isFavorite?: boolean;
  lastAskedAt?: string | null;
  lastOpenedAt?: string | null;
  organizationId: string;
  supabase: SupabaseClient;
  updatedAt?: string;
  userNotes?: string | null;
}): Promise<DocusDocumentRecord> {
  const update: {
    folder_id?: string | null;
    is_favorite?: boolean;
    last_asked_at?: string | null;
    last_opened_at?: string | null;
    updated_at: string;
    user_notes?: string | null;
  } = {
    updated_at: input.updatedAt || new Date().toISOString(),
  };

  if ("folderId" in input) {
    update.folder_id = input.folderId ?? null;
  }

  if (typeof input.isFavorite === "boolean") {
    update.is_favorite = input.isFavorite;
  }

  if ("userNotes" in input) {
    update.user_notes = input.userNotes ?? null;
  }

  if ("lastOpenedAt" in input) {
    update.last_opened_at = input.lastOpenedAt ?? null;
  }

  if ("lastAskedAt" in input) {
    update.last_asked_at = input.lastAskedAt ?? null;
  }

  const { data, error } = await input.supabase
    .from("documents")
    .update(update)
    .eq("id", input.documentId)
    .eq("organization_id", input.organizationId)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Documento no encontrado.");
  }

  return mapDocument(data as SupabaseDocumentRow);
}

export async function listSupabaseDocumentSummaries(
  supabase: SupabaseClient,
  organizationId: string,
) {
  const { data, error } = await supabase
    .from("documents")
    .select(DOCUMENT_LIST_SELECT)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseDocumentRow[]).map((row) => mapDocument(row));
}

export async function listSupabaseDocuments(
  supabase: SupabaseClient,
  organizationId: string,
) {
  const { data, error } = await supabase
    .from("documents")
    .select(DOCUMENT_WITH_CONTENT_SELECT)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseDocumentRow[]).map((row) => mapDocument(row));
}

export async function listSupabaseDocumentsPage(input: {
  folderId?: string | null;
  limit: number;
  offset: number;
  organizationId: string;
  supabase: SupabaseClient;
}) {
  let query = input.supabase
    .from("documents")
    .select(DOCUMENT_LIST_SELECT, { count: "exact" })
    .eq("organization_id", input.organizationId);

  if (input.folderId) {
    query = query.eq("folder_id", input.folderId);
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .range(input.offset, input.offset + input.limit - 1);

  if (error) {
    throw new Error(error.message);
  }

  const documents = ((data || []) as SupabaseDocumentRow[]).map((row) =>
    mapDocument(row),
  );

  return {
    documents,
    hasMore: documents.length === input.limit,
    nextOffset: input.offset + documents.length,
  };
}

export async function insertSupabaseDocument(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  title: string;
  fileType: DocusDocumentRecord["fileType"];
  originalFileName?: string | null;
  originalFilePath: string;
  processedFilePath: string | null;
  mimeType?: string | null;
  fileExtension?: string | null;
  contentHash?: string | null;
  extractedText: string;
  aiSummary: string;
  aiContext?: string | null;
  description?: string;
  category: string;
  tags: string[];
  thumbnailPath?: string | null;
  fileSizeBytes?: number | null;
  processingInstructions?: Record<string, unknown>;
  processingStage?: DocusDocumentRecord["processingStage"];
}) {
  const { data, error } = await input.supabase
    .from("documents")
    .insert({
      organization_id: input.organizationId,
      uploaded_by: input.userId,
      title: input.title,
      description: input.description ?? input.aiSummary,
      category: input.category,
      tags: input.tags,
      status: "processing",
      visibility: "organization",
      file_type: input.fileType,
      original_file_name: input.originalFileName || null,
      original_file_path: input.originalFilePath,
      processed_file_path: input.processedFilePath,
      thumbnail_path: input.thumbnailPath || null,
      mime_type: input.mimeType || null,
      file_extension: input.fileExtension || null,
      file_size_bytes: input.fileSizeBytes ?? null,
      content_hash: input.contentHash || null,
      extracted_text: input.extractedText,
      ai_summary: input.aiSummary,
      ai_context: input.aiContext || null,
      allow_download: true,
      processing_error: null,
      processing_instructions: input.processingInstructions || {},
      processing_stage: input.processingStage || "uploaded",
      processing_started_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDocument(data as SupabaseDocumentRow);
}

export async function updateSupabaseDocumentProcessing(input: {
  supabase: SupabaseClient;
  documentId: string;
  status: "processing" | "ready" | "failed";
  processingStage?: DocusDocumentRecord["processingStage"];
  title?: string;
  extractedText?: string;
  aiSummary?: string;
  description?: string;
  category?: string;
  tags?: string[];
  detectedLanguage?: string | null;
  userNotes?: string | null;
  processedFilePath?: string | null;
  thumbnailPath?: string | null;
  processingError?: string | null;
  aiContext?: string | null;
  pageCount?: number;
  retryCount?: number;
  metadataGeneratedAt?: string | null;
  embeddingsGeneratedAt?: string | null;
  lastOpenedAt?: string | null;
  lastAskedAt?: string | null;
  processingVersion?: string | null;
  ocrModel?: string | null;
  metadataModel?: string | null;
  embeddingModel?: string | null;
}) {
  const { data, error } = await input.supabase
    .from("documents")
    .update({
      status: input.status,
      title: input.title,
      extracted_text: input.extractedText,
      ai_summary: input.aiSummary,
      ai_context: input.aiContext,
      description: input.description,
      category: input.category,
      tags: input.tags,
      detected_language: input.detectedLanguage,
      user_notes: input.userNotes,
      processed_file_path: input.processedFilePath,
      thumbnail_path: input.thumbnailPath,
      processing_error: input.processingError || null,
      processing_stage:
        input.processingStage ||
        (input.status === "ready" || input.status === "failed"
          ? input.status
          : undefined),
      retry_count: input.retryCount,
      metadata_generated_at: input.metadataGeneratedAt,
      embeddings_generated_at: input.embeddingsGeneratedAt,
      last_opened_at: input.lastOpenedAt,
      last_asked_at: input.lastAskedAt,
      processing_version: input.processingVersion,
      ocr_model: input.ocrModel,
      metadata_model: input.metadataModel,
      embedding_model: input.embeddingModel,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.documentId)
    .select("*")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDocument(data as SupabaseDocumentRow, {
    pageCount: input.pageCount,
  });
}

export async function insertDocumentPages(input: {
  supabase: SupabaseClient;
  organizationId: string;
  documentId: string;
  pages: Array<{ page: number; text: string }>;
}) {
  if (!input.pages.length) {
    return;
  }

  const { error } = await input.supabase.from("document_pages").upsert(
    input.pages.map((page) => ({
      organization_id: input.organizationId,
      document_id: input.documentId,
      page_number: page.page,
      text: page.text,
    })),
    { onConflict: "document_id,page_number" },
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function insertDocumentChunk(input: {
  supabase: SupabaseClient;
  organizationId: string;
  documentId: string;
  pageNumber?: number;
  content: string;
  embedding: number[] | null;
}) {
  if (!input.content.trim()) {
    return;
  }

  const { error } = await input.supabase.from("document_chunks").insert({
    organization_id: input.organizationId,
    document_id: input.documentId,
    page_number: input.pageNumber || 1,
    content: input.content,
    embedding: input.embedding,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteDocumentChunks(input: {
  supabase: SupabaseClient;
  organizationId: string;
  documentId: string;
}) {
  const { error } = await input.supabase
    .from("document_chunks")
    .delete()
    .eq("organization_id", input.organizationId)
    .eq("document_id", input.documentId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function replaceDocumentCodes(input: {
  codes: Array<{
    boundingBox?: Record<string, unknown> | null;
    confidence?: number | null;
    format: string;
    imagePath?: string | null;
    kind?: string;
    pageNumber?: number;
    rawValue: string;
  }>;
  documentId: string;
  organizationId: string;
  supabase: SupabaseClient;
}) {
  const { error: deleteError } = await input.supabase
    .from("document_codes")
    .delete()
    .eq("document_id", input.documentId)
    .eq("organization_id", input.organizationId);

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  const rows = input.codes
    .map((code) => ({
      organization_id: input.organizationId,
      document_id: input.documentId,
      page_number: Math.max(1, Math.floor(code.pageNumber || 1)),
      format: code.format || "qr_code",
      kind: code.kind || inferDocumentCodeKind(code.rawValue),
      raw_value: code.rawValue.trim(),
      bounding_box: code.boundingBox || null,
      confidence: code.confidence ?? null,
      image_path: code.imagePath || null,
    }))
    .filter((code) => code.raw_value);

  if (!rows.length) {
    return [];
  }

  const { data, error } = await input.supabase
    .from("document_codes")
    .upsert(rows, {
      onConflict: "document_id,page_number,format,raw_value",
    })
    .select("*");

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseDocumentCodeRow[]).map(mapDocumentCode);
}

export async function listDocumentCodes(input: {
  documentId: string;
  organizationId: string;
  supabase: SupabaseClient;
}) {
  const { data, error } = await input.supabase
    .from("document_codes")
    .select("*")
    .eq("document_id", input.documentId)
    .eq("organization_id", input.organizationId)
    .order("page_number", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseDocumentCodeRow[]).map(mapDocumentCode);
}

function inferDocumentCodeKind(rawValue: string) {
  const value = rawValue.trim();

  if (/^https?:\/\//i.test(value)) return "url";
  if (/^mailto:/i.test(value) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return "email";
  }
  if (/^tel:/i.test(value)) return "phone";
  if (/BEGIN:VCARD/i.test(value)) return "vcard";
  if (/upi:|paypal|stripe|payment|pago/i.test(value)) return "payment";

  return "unknown";
}

export async function listSupabaseMessages(input: {
  supabase: SupabaseClient;
  organizationId: string;
  sessionId: string;
}) {
  const { data, error } = await input.supabase
    .from("chat_messages")
    .select(
      "id, session_id, organization_id, role, content, created_at, message_document_references(document_id, page_number, relevance_score)",
    )
    .eq("organization_id", input.organizationId)
    .eq("session_id", input.sessionId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseMessageRow[]).map(mapMessage);
}

export async function listSupabaseChatSessions(input: {
  supabase: SupabaseClient;
  organizationId: string;
  limit?: number;
  sessionId?: string;
}): Promise<DocusChatSession[]> {
  let sessionsQuery = input.supabase
    .from("chat_sessions")
    .select("id, organization_id, title, description, created_at")
    .eq("organization_id", input.organizationId)
    .order("created_at", { ascending: false });

  if (input.sessionId) {
    sessionsQuery = sessionsQuery.eq("id", input.sessionId);
  } else {
    sessionsQuery = sessionsQuery.limit(input.limit || 30);
  }

  const { data: sessionsData, error: sessionsError } = await sessionsQuery;

  if (sessionsError) {
    throw new Error(sessionsError.message);
  }

  const sessions = (sessionsData || []) as SupabaseSessionRow[];

  if (!sessions.length) {
    return [];
  }

  const sessionIds = sessions.map((session) => session.id);
  const { data: messagesData, error: messagesError } = await input.supabase
    .from("chat_messages")
    .select(
      "id, session_id, organization_id, role, content, created_at, message_document_references(document_id, page_number, relevance_score)",
    )
    .eq("organization_id", input.organizationId)
    .in("session_id", sessionIds)
    .order("created_at", { ascending: true });

  if (messagesError) {
    throw new Error(messagesError.message);
  }

  const messages = ((messagesData || []) as SupabaseMessageRow[]).map(
    mapMessage,
  );
  const documentIds = Array.from(
    new Set(
      messages.flatMap((message) =>
        message.references.map((reference) => reference.documentId),
      ),
    ),
  );
  let documentsById = new Map<string, DocusDocumentRecord>();

  if (documentIds.length) {
    const { data: documentsData, error: documentsError } = await input.supabase
      .from("documents")
      .select(DOCUMENT_LIST_SELECT)
      .eq("organization_id", input.organizationId)
      .in("id", documentIds);

    if (documentsError) {
      throw new Error(documentsError.message);
    }

    documentsById = new Map(
      ((documentsData || []) as SupabaseDocumentRow[])
        .map((row) => mapDocument(row))
        .map((document) => [document.id, document]),
    );
  }

  return sessions
    .map((session) => {
      const sessionMessages = messages.filter(
        (message) => message.sessionId === session.id,
      );
      const lastMessage = sessionMessages.at(-1);
      const usedDocumentIds = Array.from(
        new Set(
          sessionMessages.flatMap((message) =>
            message.references.map((reference) => reference.documentId),
          ),
        ),
      );

      return {
        id: session.id,
        organizationId: session.organization_id,
        title: session.title,
        description: session.description,
        createdAt: session.created_at,
        updatedAt: lastMessage?.createdAt || session.created_at,
        messageCount: sessionMessages.length,
        lastMessageContent: lastMessage?.content || null,
        documents: usedDocumentIds
          .map((documentId) => documentsById.get(documentId))
          .filter((document): document is DocusDocumentRecord =>
            Boolean(document),
          ),
      };
    })
    .sort(
      (left, right) =>
        new Date(right.updatedAt).getTime() -
        new Date(left.updatedAt).getTime(),
    );
}

type SupabaseSidebarMessageRow = {
  session_id: string;
  created_at: string;
  message_document_references?: Array<{ document_id: string }>;
};

type SupabaseSidebarFavoriteDocumentRow = {
  id: string;
  folder_id: string | null;
  title: string;
  category: string | null;
  detected_date: string | null;
  file_type: DocusSidebarFavoriteDocument["fileType"];
  is_favorite: boolean;
};

type SupabaseSidebarRecentDocumentRow = {
  id: string;
  folder_id: string | null;
  title: string;
  category: string | null;
  detected_date: string | null;
  file_type: DocusSidebarRecentDocument["fileType"];
  status: DocusSidebarRecentDocument["status"];
  processing_stage?: DocusSidebarRecentDocument["processingStage"] | null;
};

export async function listSupabaseSidebarChatSessions(input: {
  supabase: SupabaseClient;
  organizationId: string;
  limit?: number;
}): Promise<DocusSidebarChatSession[]> {
  const { data: sessionsData, error: sessionsError } = await input.supabase
    .from("chat_sessions")
    .select("id, organization_id, title, description, created_at")
    .eq("organization_id", input.organizationId)
    .order("created_at", { ascending: false })
    .limit(input.limit || 10);

  if (sessionsError) {
    throw new Error(sessionsError.message);
  }

  const sessions = (sessionsData || []) as SupabaseSessionRow[];

  if (!sessions.length) {
    return [];
  }

  const sessionIds = sessions.map((session) => session.id);
  const { data: messagesData, error: messagesError } = await input.supabase
    .from("chat_messages")
    .select("session_id, created_at, message_document_references(document_id)")
    .eq("organization_id", input.organizationId)
    .in("session_id", sessionIds)
    .order("created_at", { ascending: false });

  if (messagesError) {
    throw new Error(messagesError.message);
  }

  const messages = (messagesData || []) as SupabaseSidebarMessageRow[];

  return sessions
    .map((session) => {
      const sessionMessages = messages.filter(
        (message) => message.session_id === session.id,
      );
      const documentIds = new Set(
        sessionMessages.flatMap((message) =>
          (message.message_document_references || []).map(
            (reference) => reference.document_id,
          ),
        ),
      );
      const lastMessage = sessionMessages[0];

      return {
        id: session.id,
        title: session.title || "Nueva conversación",
        documentsCount: documentIds.size,
        updatedAt: lastMessage?.created_at || session.created_at,
      };
    })
    .sort(
      (left, right) =>
        new Date(right.updatedAt).getTime() -
        new Date(left.updatedAt).getTime(),
    )
    .map(({ updatedAt: _updatedAt, ...session }) => session);
}

export async function listSupabaseSidebarRecentDocuments(input: {
  supabase: SupabaseClient;
  organizationId: string;
  limit?: number;
}): Promise<DocusSidebarRecentDocument[]> {
  const { data, error } = await input.supabase
    .from("documents")
    .select(
      "id, folder_id, title, category, detected_date, file_type, status, processing_stage",
    )
    .eq("organization_id", input.organizationId)
    .order("created_at", { ascending: false })
    .limit(input.limit || 5);

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseSidebarRecentDocumentRow[]).map(
    (document) => ({
      id: document.id,
      folderId: document.folder_id,
      title: document.title,
      category: document.category,
      detectedDate: document.detected_date,
      fileType: document.file_type,
      status: document.status,
      processingStage: document.processing_stage || undefined,
    }),
  );
}

export async function listSupabaseSidebarFavoriteDocuments(input: {
  supabase: SupabaseClient;
  organizationId: string;
  limit?: number;
}): Promise<DocusSidebarFavoriteDocument[]> {
  const { data, error } = await input.supabase
    .from("documents")
    .select(
      "id, folder_id, title, category, detected_date, file_type, is_favorite",
    )
    .eq("organization_id", input.organizationId)
    .eq("is_favorite", true)
    .order("updated_at", { ascending: false })
    .limit(input.limit || 10);

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseSidebarFavoriteDocumentRow[]).map(
    (document) => ({
      id: document.id,
      folderId: document.folder_id,
      title: document.title,
      category: document.category,
      detectedDate: document.detected_date,
      fileType: document.file_type,
      isFavorite: document.is_favorite,
    }),
  );
}

type SupabaseFolderRow = {
  id: string;
  organization_id: string;
  name: string;
  parent_id: string | null;
  created_by: string | null;
  created_at: string;
};

export type DocusFolderRecord = {
  id: string;
  organizationId: string;
  name: string;
  parentId: string | null;
  createdBy: string | null;
  createdAt: string;
};

function mapFolder(row: SupabaseFolderRow): DocusFolderRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    parentId: row.parent_id,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function listSupabaseFolders(input: {
  supabase: SupabaseClient;
  organizationId: string;
}): Promise<DocusFolderRecord[]> {
  const { data, error } = await input.supabase
    .from("folders")
    .select("id, organization_id, name, parent_id, created_by, created_at")
    .eq("organization_id", input.organizationId)
    .order("name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as SupabaseFolderRow[]).map(mapFolder);
}

export async function listSupabaseFoldersPage(input: {
  limit: number;
  offset: number;
  organizationId: string;
  supabase: SupabaseClient;
}) {
  const { data, error } = await input.supabase
    .from("folders")
    .select("id, organization_id, name, parent_id, created_by, created_at")
    .eq("organization_id", input.organizationId)
    .order("name", { ascending: true })
    .range(input.offset, input.offset + input.limit - 1);

  if (error) {
    throw new Error(error.message);
  }

  const folders = ((data || []) as SupabaseFolderRow[]).map(mapFolder);

  return {
    folders,
    hasMore: folders.length === input.limit,
    nextOffset: input.offset + folders.length,
  };
}

export async function getSupabaseFolder(input: {
  folderId: string;
  organizationId: string;
  supabase: SupabaseClient;
}): Promise<DocusFolderRecord> {
  const { data, error } = await input.supabase
    .from("folders")
    .select("id, organization_id, name, parent_id, created_by, created_at")
    .eq("id", input.folderId)
    .eq("organization_id", input.organizationId)
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Carpeta no encontrada.");
  }

  return mapFolder(data as SupabaseFolderRow);
}

export async function createSupabaseFolder(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  name: string;
  parentId?: string | null;
}): Promise<DocusFolderRecord> {
  const { data, error } = await input.supabase
    .from("folders")
    .insert({
      organization_id: input.organizationId,
      name: input.name,
      parent_id: input.parentId || null,
      created_by: input.userId,
    })
    .select("id, organization_id, name, parent_id, created_by, created_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapFolder(data as SupabaseFolderRow);
}
