export const DOCUMENT_PAGE_SIZE = 24;
export const MAX_DOCUMENT_PAGE_SIZE = 48;

export function normalizeDocumentPageRequest(
  rawOffset: string | null,
  rawLimit: string | null,
) {
  const parsedOffset = Number.parseInt(rawOffset || "", 10);
  const parsedLimit = Number.parseInt(rawLimit || "", 10);

  return {
    offset: Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0,
    limit: Number.isFinite(parsedLimit)
      ? Math.min(MAX_DOCUMENT_PAGE_SIZE, Math.max(1, parsedLimit))
      : DOCUMENT_PAGE_SIZE,
  };
}
