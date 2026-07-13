export const documentFileExtensions: Record<string, string> = {
  pdf: "pdf",
  word: "docx",
  excel: "xlsx",
  powerpoint: "pptx",
  text: "txt",
  markdown: "md",
  csv: "csv",
  rtf: "rtf",
  image: "jpg",
};

export function fileExtension(fileType: string) {
  return documentFileExtensions[fileType] || "file";
}

export function contentType(fileType: string, inline = false) {
  const types: Record<string, string> = {
    pdf: "application/pdf",
    word: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    excel: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    powerpoint:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    text: "text/plain",
    markdown: "text/markdown",
    csv: "text/csv",
    rtf: "application/rtf",
    image: "image/jpeg",
  };

  return (
    types[fileType] ||
    (inline ? "application/octet-stream" : "application/octet-stream")
  );
}

type BuildDocumentDownloadFileNameInput = {
  title: string | null | undefined;
  fileType: string;
  category?: string | null;
  detectedDate?: string | null;
};

function stripKnownExtension(value: string) {
  const knownExtensions = Object.values(documentFileExtensions).join("|");
  return value.replace(new RegExp(`\\.(${knownExtensions})$`, "i"), "");
}

export function slugifyDocumentName(value: string) {
  return stripKnownExtension(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " y ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

function isGenericDocumentName(slug: string) {
  return (
    !slug ||
    /^(img|image|foto|photo|scan|scanned|screenshot|captura|whatsapp|documento|document|archivo|file|untitled|sin-titulo)(-?\d+)?$/.test(
      slug,
    ) ||
    /^(img|image|foto|photo|scan|screenshot|captura)-\d+/.test(slug)
  );
}

function normalizedDate(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const match = value.match(/^\d{4}-\d{2}-\d{2}/);
  return match?.[0] || null;
}

export function buildDocumentDownloadFileName({
  title,
  fileType,
  category,
  detectedDate,
}: BuildDocumentDownloadFileNameInput) {
  const titleSlug = slugifyDocumentName(title || "");
  const categorySlug = slugifyDocumentName(category || "");
  const date = normalizedDate(detectedDate);
  const baseSlug = isGenericDocumentName(titleSlug)
    ? [categorySlug === "general" ? "" : categorySlug, date]
        .filter(Boolean)
        .join("-") || "documento-docusai"
    : titleSlug;

  return `${baseSlug}.${fileExtension(fileType)}`;
}
