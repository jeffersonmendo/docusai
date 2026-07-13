import { NextResponse } from "next/server";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  insertDocumentPages,
  insertSupabaseDocument,
  listSupabaseDocumentSummaries,
  replaceDocumentCodes,
  updateSupabaseDocumentProcessing,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

const parseTagsField = (value: FormDataEntryValue | null) => {
  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (Array.isArray(parsed)) {
      return parsed
        .filter((tag): tag is string => typeof tag === "string")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 8);
    }
  } catch {
    // Allow comma-separated tags from simple forms.
  }

  return value
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
};

const parseProcessingInstructionsField = (value: FormDataEntryValue | null) => {
  if (typeof value !== "string" || !value.trim()) {
    return {};
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

const parsePageTextsField = (value: FormDataEntryValue | null) => {
  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map((page, index) => ({
      page:
        typeof page?.page === "number" && Number.isFinite(page.page)
          ? Math.max(1, Math.floor(page.page))
          : index + 1,
      text: typeof page?.text === "string" ? page.text.trim() : "",
    }));
  } catch {
    return [];
  }
};

const parseDetectedCodesField = (value: FormDataEntryValue | null) => {
  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map((code) => ({
        boundingBox:
          code?.boundingBox &&
          typeof code.boundingBox === "object" &&
          !Array.isArray(code.boundingBox)
            ? (code.boundingBox as Record<string, unknown>)
            : null,
        confidence:
          typeof code?.confidence === "number" &&
          Number.isFinite(code.confidence)
            ? code.confidence
            : null,
        format: typeof code?.format === "string" ? code.format : "qr_code",
        imagePath: typeof code?.imagePath === "string" ? code.imagePath : null,
        kind: typeof code?.kind === "string" ? code.kind : "unknown",
        pageNumber:
          typeof code?.pageNumber === "number" &&
          Number.isFinite(code.pageNumber)
            ? Math.max(1, Math.floor(code.pageNumber))
            : 1,
        rawValue: typeof code?.rawValue === "string" ? code.rawValue : "",
      }))
      .filter((code) => code.rawValue.trim());
  } catch {
    return [];
  }
};

function inferFileType(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() || "";

  if (
    file.type.startsWith("image/") ||
    [
      "jpg",
      "jpeg",
      "png",
      "heic",
      "heif",
      "webp",
      "tiff",
      "tif",
      "bmp",
    ].includes(extension)
  ) {
    return "image" as const;
  }

  if (file.type === "application/pdf" || extension === "pdf") {
    return "pdf" as const;
  }

  if (extension === "docx") return "word" as const;
  if (extension === "xlsx") return "excel" as const;
  if (extension === "pptx") return "powerpoint" as const;
  if (extension === "txt") return "text" as const;
  if (extension === "md") return "markdown" as const;
  if (extension === "csv") return "csv" as const;
  if (extension === "rtf") return "rtf" as const;

  return null;
}

const fileExtensionFromName = (fileName: string) =>
  fileName.split(".").pop()?.toLowerCase() || null;

async function sha256Hex(file: File) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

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

function pagePlaceholders(pageCount: number) {
  return Array.from({ length: Math.max(1, pageCount) }, (_, index) => ({
    page: index + 1,
    text: "",
  }));
}

export async function GET(request: Request) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  try {
    return NextResponse.json({
      documents: await listSupabaseDocumentSummaries(
        supabase,
        context.organizationId,
      ),
    });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Error Supabase" },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Debes enviar un archivo." },
      { status: 400 },
    );
  }

  const fileType = inferFileType(file);

  if (!fileType) {
    return NextResponse.json(
      { error: "Tipo de archivo no soportado." },
      { status: 400 },
    );
  }

  try {
    const submittedTitle = formData.get("title");
    const submittedDescription = formData.get("description");
    const submittedExtractedText = formData.get("extractedText");
    const submittedAiContext = formData.get("aiContext");
    const submittedPages = Number(formData.get("pages") || 0);
    const submittedThumbnail = formData.get("thumbnail");
    const submittedTags = parseTagsField(formData.get("tags"));
    const submittedPageTexts = parsePageTextsField(formData.get("pageTexts"));
    const submittedProcessingInstructions = parseProcessingInstructionsField(
      formData.get("processingInstructions"),
    );
    const submittedCodes = parseDetectedCodesField(
      formData.get("detectedCodes"),
    );
    const aiContext =
      typeof submittedAiContext === "string" && submittedAiContext.trim()
        ? submittedAiContext.trim()
        : null;
    const extractedText =
      typeof submittedExtractedText === "string" &&
      submittedExtractedText.trim()
        ? submittedExtractedText.trim()
        : aiContext
          ? `Contexto del usuario: ${aiContext}`
          : "";
    const title =
      typeof submittedTitle === "string" && submittedTitle.trim()
        ? submittedTitle.trim()
        : file.name.replace(/\.[^.]+$/, "") || file.name;
    const description =
      typeof submittedDescription === "string" && submittedDescription.trim()
        ? submittedDescription.trim()
        : aiContext || "Pendiente de procesamiento.";
    const pageCount = Math.max(
      submittedPageTexts.length,
      Number.isFinite(submittedPages) ? submittedPages : 0,
      1,
    );
    const documentId = crypto.randomUUID();
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const originalPath = `${context.organizationId}/${documentId}/${safeFileName}`;
    const contentHash = await sha256Hex(file);
    const mimeType = file.type || "application/octet-stream";
    const fileExtension = fileExtensionFromName(file.name);
    const originalUpload = await supabase.storage
      .from("document-originals")
      .upload(originalPath, file, {
        contentType: mimeType,
      });

    if (originalUpload.error) {
      throw new Error(originalUpload.error.message);
    }

    let thumbnailPath: string | null = null;

    if (submittedThumbnail instanceof File && submittedThumbnail.size > 0) {
      thumbnailPath = `${context.organizationId}/${documentId}/cover.jpg`;
      const thumbnailUpload = await supabase.storage
        .from("document-thumbnails")
        .upload(thumbnailPath, submittedThumbnail, {
          contentType: submittedThumbnail.type || "image/jpeg",
          upsert: false,
        });

      if (thumbnailUpload.error) {
        thumbnailPath = null;
      }
    }

    let document = await insertSupabaseDocument({
      supabase,
      organizationId: context.organizationId,
      userId: context.userId,
      title,
      fileType,
      originalFileName: file.name,
      originalFilePath: originalPath,
      processedFilePath: null,
      mimeType,
      fileExtension,
      contentHash,
      fileSizeBytes: file.size,
      extractedText,
      aiSummary: "",
      aiContext,
      description,
      category: "General",
      tags: submittedTags,
      thumbnailPath,
      processingInstructions: submittedProcessingInstructions,
      processingStage: submittedPageTexts.length
        ? "text_extracted"
        : "uploaded",
    });

    await insertDocumentPages({
      supabase,
      organizationId: context.organizationId,
      documentId: document.id,
      pages: submittedPageTexts.length
        ? submittedPageTexts
        : pagePlaceholders(pageCount),
    });

    if (submittedCodes.length) {
      await replaceDocumentCodes({
        supabase,
        organizationId: context.organizationId,
        documentId: document.id,
        codes: submittedCodes,
      });
    }

    if (thumbnailPath) {
      document = await updateSupabaseDocumentProcessing({
        supabase,
        documentId: document.id,
        status: "processing",
        thumbnailPath,
        processingStage: submittedPageTexts.length
          ? "text_extracted"
          : "thumbnail_created",
        pageCount,
      });
    }

    return NextResponse.json({ document }, { status: 202 });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Error Supabase" },
      { status: 400 },
    );
  }
}
