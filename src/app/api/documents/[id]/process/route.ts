import { NextResponse } from "next/server";

import {
  createPdfFirstPageCover,
  processUploadedDocument,
} from "@/lib/docusai/document-processing";
import { createEmbedding } from "@/lib/docusai/embeddings";
import {
  ASSIGNABLE_DOCUMENT_STATUSES,
  chooseFolderAssignment,
  documentIdsForFolderAssignment,
} from "@/lib/docusai/folder-assignment";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";
import {
  createSupabaseFolder,
  deleteDocumentChunks,
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  insertDocumentChunk,
  insertDocumentPages,
  listDocumentCodes,
  mapDocument,
  updateSupabaseDocument,
  updateSupabaseDocumentProcessing,
} from "@/lib/docusai/supabase-store";
import { buildEmbeddingChunks } from "@/lib/docusai/text-budgeting";
import { createClient } from "@/lib/supabase/server";

const PROCESSING_VERSION = "2026-07-10.document-metadata-v1";

const inferCategory = (text: string) => {
  const normalized = text.toLowerCase();

  if (/luz|energia|electric|agua|internet|servicio/.test(normalized)) {
    return "Servicios";
  }

  if (/contrato|clausula|proveedor/.test(normalized)) {
    return "Legal";
  }

  if (/factura|invoice|recibo|pago|stripe|saas/.test(normalized)) {
    return "Facturación";
  }

  return "General";
};

const inferTags = (text: string) => {
  const normalized = text.toLowerCase();
  return [
    "luz",
    "agua",
    "internet",
    "factura",
    "recibo",
    "contrato",
    "proveedor",
    "stripe",
    "saas",
  ].filter((tag) => normalized.includes(tag));
};

const summarize = (text: string, title: string) => {
  const clean = text.replace(/\s+/g, " ").trim();

  if (!clean) {
    return `${title} listo para OCR, búsqueda y chat.`;
  }

  return clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
};

async function getRequiredSupabaseContext(request: Request) {
  const supabase = await createClient();

  if (!supabase) {
    return {
      error: NextResponse.json(
        { error: "Supabase no está configurado." },
        { status: 503 },
      ),
      supabase: null,
      context: null,
    };
  }

  const context = await getCurrentUserAndOrganization(supabase, {
    organizationSlug: getOrganizationSlugFromRequest(request),
  });

  if (!context?.userId) {
    return {
      error: NextResponse.json(
        { error: "Debes iniciar sesión." },
        { status: 401 },
      ),
      supabase: null,
      context: null,
    };
  }

  if (!context.organizationId) {
    return {
      error: NextResponse.json(
        { error: "Debes crear una organización." },
        { status: 409 },
      ),
      supabase: null,
      context: null,
    };
  }

  return { error: null, supabase, context };
}

async function assignDocumentToSmartFolder(input: {
  category: string;
  documentId: string;
  extractedText: string;
  organizationId: string;
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
  tags: string[];
  title: string;
  userId: string;
}) {
  const { data: folderRows, error: folderError } = await input.supabase
    .from("folders")
    .select("id, name")
    .eq("organization_id", input.organizationId);

  if (folderError) {
    throw new Error(folderError.message);
  }

  const folders = (folderRows || []).map((folder) => ({
    id: String(folder.id),
    name: String(folder.name),
  }));
  const decision = chooseFolderAssignment({
    category: input.category,
    existingFolders: folders,
    tags: input.tags,
    text: input.extractedText.slice(0, 2000),
    title: input.title,
  });

  if (decision.kind === "none") {
    return null;
  }

  const folder =
    decision.kind === "reuse"
      ? { id: decision.folderId, name: decision.folderName }
      : await createSupabaseFolder({
          supabase: input.supabase,
          organizationId: input.organizationId,
          userId: input.userId,
          name: decision.folderName,
        });

  const { data: documentRows, error: documentError } = await input.supabase
    .from("documents")
    .select("id, folder_id, title, category, tags")
    .eq("organization_id", input.organizationId)
    .in("status", [...ASSIGNABLE_DOCUMENT_STATUSES]);

  if (documentError) {
    throw new Error(documentError.message);
  }

  const documentIds = documentIdsForFolderAssignment({
    currentDocumentId: input.documentId,
    targetFolderName: folder.name,
    documents: (documentRows || []).map((document) => ({
      id: String(document.id),
      folderId: document.folder_id ? String(document.folder_id) : null,
      title: String(document.title || ""),
      category: document.category ? String(document.category) : null,
      tags: Array.isArray(document.tags)
        ? document.tags.filter((tag): tag is string => typeof tag === "string")
        : [],
    })),
  });

  if (documentIds.length) {
    const { error: groupError } = await input.supabase
      .from("documents")
      .update({ folder_id: folder.id })
      .eq("organization_id", input.organizationId)
      .in("id", documentIds);

    if (groupError) {
      throw new Error(groupError.message);
    }
  }

  return folder;
}

function originalFileName(path: string) {
  return decodeURIComponent(path.split("/").pop() || "documento");
}

function getPreferredAppLanguage(request: Request) {
  return request.headers.get("accept-language")?.split(",")[0]?.trim() || "es";
}

function appendDetectedCodesToPageTexts(
  pageTexts: Array<{ page: number; text: string }>,
  codes: Array<{
    format: string;
    kind: string;
    pageNumber: number;
    rawValue: string;
  }>,
) {
  if (!codes.length) {
    return pageTexts;
  }

  const codesByPage = new Map<number, string[]>();

  for (const code of codes) {
    const page = Math.max(1, Math.floor(code.pageNumber || 1));
    const lines = codesByPage.get(page) || [];
    lines.push(
      `- Formato: ${code.format}; tipo: ${code.kind}; valor: ${code.rawValue}`,
    );
    codesByPage.set(page, lines);
  }

  const pages = pageTexts.length ? pageTexts : [{ page: 1, text: "" }];
  const seenPages = new Set<number>();
  const withCodes = pages.map((page) => {
    seenPages.add(page.page);
    const lines = codesByPage.get(page.page);

    if (!lines?.length) {
      return page;
    }

    return {
      ...page,
      text: [
        page.text,
        `Códigos detectados en la página ${page.page}:`,
        ...lines,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  });

  for (const [page, lines] of codesByPage) {
    if (seenPages.has(page)) {
      continue;
    }

    withCodes.push({
      page,
      text: [`Códigos detectados en la página ${page}:`, ...lines].join("\n"),
    });
  }

  return withCodes.sort((left, right) => left.page - right.page);
}

async function downloadOriginalFile(input: {
  document: DocusDocumentRecord;
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
}) {
  const { data, error } = await input.supabase.storage
    .from("document-originals")
    .download(input.document.originalFilePath);

  if (error || !data) {
    throw new Error(error?.message || "No pude descargar el archivo original.");
  }

  return new File([data], originalFileName(input.document.originalFilePath), {
    type: data.type || "application/octet-stream",
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  const { id } = await params;

  try {
    const { data: documentRow, error: documentError } = await supabase
      .from("documents")
      .select("*, document_pages(page_number)")
      .eq("id", id)
      .eq("organization_id", context.organizationId)
      .single();

    if (documentError || !documentRow) {
      return NextResponse.json(
        { error: "Documento no encontrado." },
        { status: 404 },
      );
    }

    let document = mapDocument(documentRow as never);

    if (document.status === "ready") {
      return NextResponse.json({ document });
    }

    await updateSupabaseDocumentProcessing({
      supabase,
      documentId: document.id,
      status: "processing",
      processingStage: "text_extracting",
      retryCount: (document.retryCount || 0) + 1,
    });

    const { data: pageRows, error: pageError } = await supabase
      .from("document_pages")
      .select("page_number, text")
      .eq("document_id", document.id)
      .eq("organization_id", context.organizationId)
      .order("page_number", { ascending: true });

    if (pageError) {
      throw new Error(pageError.message);
    }

    const storedPageTexts = (pageRows || []).map((page) => ({
      page: Number(page.page_number) || 1,
      text: typeof page.text === "string" ? page.text : "",
    }));
    const originalFile = await downloadOriginalFile({ document, supabase });
    const processed = await processUploadedDocument(originalFile, {
      extractedText: document.extractedText || undefined,
      pageTexts: storedPageTexts,
      pages: document.pages,
      skipServerOcr: false,
      userContext: document.aiContext,
      appLanguage: getPreferredAppLanguage(request),
    });
    const basePageTexts = processed.pageTexts.length
      ? processed.pageTexts
      : storedPageTexts.length
        ? storedPageTexts
        : [
            {
              page: 1,
              text: processed.extractedText || document.extractedText,
            },
          ];
    const documentCodes = await listDocumentCodes({
      supabase,
      organizationId: context.organizationId,
      documentId: document.id,
    });
    const pageTexts = appendDetectedCodesToPageTexts(
      basePageTexts,
      documentCodes,
    );
    const extractedText = [
      document.aiContext ? `Contexto del usuario: ${document.aiContext}` : "",
      pageTexts
        .map((page) => page.text)
        .filter(Boolean)
        .join("\n\n") ||
        processed.extractedText ||
        document.extractedText ||
        `Documento subido: ${document.title}. OCR no detectó texto legible.`,
    ]
      .filter(Boolean)
      .join("\n\n");
    const finalTitle = processed.title || document.title;
    const aiSummary = processed.summary || summarize(extractedText, finalTitle);
    const description =
      processed.description || document.description || aiSummary;
    const category =
      processed.category || inferCategory(`${finalTitle} ${extractedText}`);
    const tags = processed.tags.length
      ? processed.tags
      : document.tags.length
        ? document.tags
        : inferTags(`${finalTitle} ${extractedText}`);
    let processedPath = document.processedFilePath;

    if (processed.processedPdf && !processedPath) {
      processedPath = `${context.organizationId}/${document.id}/processed.pdf`;
      const processedUpload = await supabase.storage
        .from("document-processed")
        .upload(processedPath, processed.processedPdf, {
          contentType: "application/pdf",
          upsert: true,
        });

      if (processedUpload.error) {
        throw new Error(processedUpload.error.message);
      }
    }

    let thumbnailPath = document.thumbnailPath;

    if (document.fileType === "pdf" && !thumbnailPath) {
      const cover = await createPdfFirstPageCover({
        bytes: processed.originalBytes,
      });

      thumbnailPath = `${context.organizationId}/${document.id}/cover.png`;
      const coverUpload = await supabase.storage
        .from("document-thumbnails")
        .upload(thumbnailPath, cover, {
          contentType: "image/png",
          upsert: true,
        });

      if (coverUpload.error) {
        throw new Error(coverUpload.error.message);
      }

      document = await updateSupabaseDocumentProcessing({
        supabase,
        documentId: document.id,
        status: "processing",
        processingStage: "thumbnail_created",
        thumbnailPath,
        pageCount: Math.max(processed.pages || 0, pageTexts.length, 1),
      });
    }

    document = await updateSupabaseDocumentProcessing({
      supabase,
      documentId: document.id,
      status: "processing",
      processingStage: "metadata_generating",
      pageCount: Math.max(processed.pages || 0, pageTexts.length, 1),
    });

    await insertDocumentPages({
      supabase,
      organizationId: context.organizationId,
      documentId: document.id,
      pages: pageTexts,
    });

    document = await updateSupabaseDocumentProcessing({
      supabase,
      documentId: document.id,
      status: "processing",
      processingStage: "metadata_generated",
      title: finalTitle,
      extractedText,
      aiSummary: document.aiContext
        ? `${aiSummary} Contexto del usuario: ${document.aiContext}`
        : aiSummary,
      aiContext: document.aiContext,
      description,
      category,
      tags,
      detectedLanguage: processed.detectedLanguage,
      processedFilePath: processedPath,
      thumbnailPath,
      metadataGeneratedAt: new Date().toISOString(),
      processingVersion: PROCESSING_VERSION,
      ocrModel:
        process.env.OPENAI_OCR_MODEL ||
        process.env.OPENAI_DOCUMENT_MODEL ||
        process.env.OPENAI_MODEL ||
        null,
      metadataModel:
        process.env.OPENAI_DOCUMENT_MODEL || process.env.OPENAI_MODEL || null,
      pageCount: Math.max(processed.pages || 0, pageTexts.length, 1),
    });

    await deleteDocumentChunks({
      supabase,
      organizationId: context.organizationId,
      documentId: document.id,
    });

    document = await updateSupabaseDocumentProcessing({
      supabase,
      documentId: document.id,
      status: "processing",
      processingStage: "embeddings_generating",
      pageCount: Math.max(processed.pages || 0, pageTexts.length, 1),
    });

    const embeddingChunks = buildEmbeddingChunks({
      pageTexts,
      maxChunkCharacters: Number(
        process.env.DOCUSAI_EMBEDDING_CHUNK_MAX_CHARS || 2000,
      ),
      maxChunks: Number(process.env.DOCUSAI_EMBEDDING_MAX_CHUNKS || 40),
      maxTotalCharacters: Number(
        process.env.DOCUSAI_EMBEDDING_MAX_TOTAL_CHARS || 60000,
      ),
    });

    for (const chunk of embeddingChunks) {
      const embedding = await createEmbedding(chunk.text);
      await insertDocumentChunk({
        supabase,
        organizationId: context.organizationId,
        documentId: document.id,
        pageNumber: chunk.page,
        content: chunk.text,
        embedding,
      });
    }

    document = await updateSupabaseDocumentProcessing({
      supabase,
      documentId: document.id,
      status: "processing",
      processingStage: "embeddings_generated",
      embeddingsGeneratedAt: new Date().toISOString(),
      embeddingModel:
        process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
      pageCount: Math.max(processed.pages || 0, pageTexts.length, 1),
    });

    try {
      document = await updateSupabaseDocumentProcessing({
        supabase,
        documentId: document.id,
        status: "processing",
        processingStage: "folder_assigning",
        pageCount: Math.max(processed.pages || 0, pageTexts.length, 1),
      });

      const folder = await assignDocumentToSmartFolder({
        supabase,
        organizationId: context.organizationId,
        userId: context.userId,
        documentId: document.id,
        title: finalTitle,
        category,
        tags,
        extractedText,
      });

      if (folder) {
        document = await updateSupabaseDocument({
          supabase,
          documentId: document.id,
          organizationId: context.organizationId,
          folderId: folder.id,
        });
      }
    } catch (folderAssignmentError) {
      console.error("No se pudo asignar la carpeta automática.", {
        documentId: document.id,
        error:
          folderAssignmentError instanceof Error
            ? folderAssignmentError.message
            : String(folderAssignmentError),
      });
      // Keep the document processable even when automatic organization fails.
    }

    document = await updateSupabaseDocumentProcessing({
      supabase,
      documentId: document.id,
      status: "ready",
      processingStage: "ready",
      pageCount: Math.max(processed.pages || 0, pageTexts.length, 1),
    });

    return NextResponse.json({ document });
  } catch (caught) {
    const message =
      caught instanceof Error ? caught.message : "Error procesando documento.";

    try {
      await updateSupabaseDocumentProcessing({
        supabase,
        documentId: id,
        status: "failed",
        processingStage: "failed",
        processingError: message,
      });
    } catch {
      // If marking as failed also fails, return the original processing error.
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
