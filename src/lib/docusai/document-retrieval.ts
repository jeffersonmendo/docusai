import type { DocusDocumentRecord } from "./schemas";

const MIN_USABLE_TEXT_LENGTH = 40;
const MAX_RETRIEVED_DOCUMENTS = 5;

export type DocumentRetrievalMode = "content" | "metadata";

export type DocumentRetrievalFilters = {
  categoryName: string | null;
  fileType: DocusDocumentRecord["fileType"] | null;
  folderName: string | null;
  isFavorite: boolean | null;
  maxSizeBytes: number | null;
  minSizeBytes: number | null;
  searchTerm: string | null;
  status: DocusDocumentRecord["status"] | null;
  tagName: string | null;
};

export type DocumentFolderSummary = {
  id: string;
  name: string;
};

export type DocumentRetrievalPlan = {
  filters?: DocumentRetrievalFilters | null;
  mode?: DocumentRetrievalMode | null;
};

export function normalizeDocumentSearchText(value: string) {
  const decomposed = value.toLowerCase().normalize("NFD");
  let output = "";
  let previousWasSpace = true;

  for (const character of decomposed) {
    const code = character.charCodeAt(0);
    const isCombiningMark = code >= 0x0300 && code <= 0x036f;

    if (isCombiningMark) {
      continue;
    }

    if (character.trim() === "") {
      if (!previousWasSpace) {
        output += " ";
        previousWasSpace = true;
      }
      continue;
    }

    output += character;
    previousWasSpace = false;
  }

  return output.trim();
}

export function isUsableDocumentEvidence(document: DocusDocumentRecord) {
  if (document.status !== "ready") {
    return false;
  }

  return (
    normalizeDocumentSearchText(buildDocumentEvidenceText(document)).length >=
    MIN_USABLE_TEXT_LENGTH
  );
}

export function buildDocumentEvidenceText(document: DocusDocumentRecord) {
  return [
    `Title: ${document.title}`,
    document.originalFileName
      ? `Original file name: ${document.originalFileName}`
      : "",
    `File type: ${document.fileType}`,
    `Status: ${document.status}`,
    `Category: ${document.category || "Uncategorized"}`,
    document.tags.length ? `Tags: ${document.tags.join(", ")}` : "",
    `Pages: ${document.pages}`,
    document.fileSizeBytes ? `Size bytes: ${document.fileSizeBytes}` : "",
    `Uploaded at: ${document.createdAt}`,
    document.detectedDate ? `Document date: ${document.detectedDate}` : "",
    document.detectedLanguage
      ? `Detected language: ${document.detectedLanguage}`
      : "",
    document.description ? `Description: ${document.description}` : "",
    document.aiSummary ? `Summary: ${document.aiSummary}` : "",
    "Content:",
    document.extractedText || "",
  ]
    .filter(Boolean)
    .join("\n");
}

function searchTokens(value: string) {
  const stopwords = new Set([
    "a",
    "an",
    "and",
    "buscar",
    "busca",
    "de",
    "del",
    "document",
    "documento",
    "el",
    "en",
    "find",
    "for",
    "la",
    "look",
    "mi",
    "my",
    "the",
  ]);

  return normalizeDocumentSearchText(value)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !stopwords.has(token));
}

function expandedSearchTokens(value: string) {
  const tokens = new Set(searchTokens(value));
  const synonyms: Record<string, string[]> = {
    certificate: ["certificacion", "certificado"],
    certification: ["certificacion", "certificado"],
    certificado: ["certificate", "certification", "certificacion"],
    certificacion: ["certificate", "certification", "certificado"],
    english: ["ingles"],
    ingles: ["english"],
  };

  for (const token of Array.from(tokens)) {
    for (const synonym of synonyms[token] || []) {
      tokens.add(synonym);
    }
  }

  return Array.from(tokens);
}

export function scoreDocumentEvidence(
  document: DocusDocumentRecord,
  query: string,
) {
  const target = normalizeDocumentSearchText(query);

  if (!target) {
    return 0;
  }

  const evidence = normalizeDocumentSearchText(
    buildDocumentEvidenceText(document),
  );
  const metadata = normalizeDocumentSearchText(
    [
      document.title,
      document.originalFileName || "",
      document.category,
      document.aiSummary,
      document.description,
      document.tags.join(" "),
    ].join(" "),
  );
  let score = 0;

  if (metadata === target || evidence === target) {
    score = Math.max(score, 100);
  }

  if (metadata.includes(target)) {
    score = Math.max(score, 90);
  } else if (evidence.includes(target)) {
    score = Math.max(score, 75);
  }

  const targetTokens = expandedSearchTokens(query);
  if (targetTokens.length) {
    const metadataTokens = new Set(expandedSearchTokens(metadata));
    const evidenceTokens = new Set(expandedSearchTokens(evidence));
    const metadataMatches = targetTokens.filter((token) =>
      metadataTokens.has(token),
    ).length;
    const evidenceMatches = targetTokens.filter((token) =>
      evidenceTokens.has(token),
    ).length;
    const metadataScore = Math.round(
      (metadataMatches / targetTokens.length) * 80,
    );
    const evidenceScore = Math.round(
      (evidenceMatches / targetTokens.length) * 65,
    );

    score = Math.max(score, metadataScore, evidenceScore);
  }

  return score;
}

export function filterDocumentsByEvidenceFields(input: {
  documents: DocusDocumentRecord[];
  filters: DocumentRetrievalFilters;
  folders: DocumentFolderSummary[];
}) {
  const folderIds = input.filters.folderName
    ? new Set(
        input.folders
          .filter((folder) =>
            normalizeDocumentSearchText(folder.name).includes(
              normalizeDocumentSearchText(input.filters.folderName || ""),
            ),
          )
          .map((folder) => folder.id),
      )
    : null;

  return input.documents.filter((document) => {
    if (
      input.filters.fileType &&
      document.fileType !== input.filters.fileType
    ) {
      return false;
    }

    if (input.filters.status && document.status !== input.filters.status) {
      return false;
    }

    if (
      input.filters.isFavorite !== null &&
      document.isFavorite !== input.filters.isFavorite
    ) {
      return false;
    }

    if (
      folderIds &&
      (!document.folderId || !folderIds.has(document.folderId))
    ) {
      return false;
    }

    if (
      input.filters.categoryName &&
      !normalizeDocumentSearchText(document.category).includes(
        normalizeDocumentSearchText(input.filters.categoryName),
      )
    ) {
      return false;
    }

    if (
      input.filters.tagName &&
      !document.tags.some((tag) =>
        normalizeDocumentSearchText(tag).includes(
          normalizeDocumentSearchText(input.filters.tagName || ""),
        ),
      )
    ) {
      return false;
    }

    if (
      input.filters.minSizeBytes &&
      (!document.fileSizeBytes ||
        document.fileSizeBytes < input.filters.minSizeBytes)
    ) {
      return false;
    }

    if (
      input.filters.maxSizeBytes &&
      (!document.fileSizeBytes ||
        document.fileSizeBytes > input.filters.maxSizeBytes)
    ) {
      return false;
    }

    if (
      input.filters.searchTerm &&
      scoreDocumentEvidence(document, input.filters.searchTerm) < 45
    ) {
      return false;
    }

    return true;
  });
}

function uniqueDocumentsById(documents: DocusDocumentRecord[]) {
  const uniqueDocuments = new Map<string, DocusDocumentRecord>();

  for (const document of documents) {
    uniqueDocuments.set(document.id, document);
  }

  return Array.from(uniqueDocuments.values());
}

export function retrieveDocumentsForQuestion(input: {
  allDocuments: DocusDocumentRecord[];
  explicitDocuments: DocusDocumentRecord[];
  folders: DocumentFolderSummary[];
  maxDocuments?: number;
  plan?: DocumentRetrievalPlan | null;
  question: string;
  vectorDocuments?: DocusDocumentRecord[];
}) {
  const maxDocuments = input.maxDocuments || MAX_RETRIEVED_DOCUMENTS;

  if (input.explicitDocuments.length) {
    return input.explicitDocuments
      .filter(isUsableDocumentEvidence)
      .slice(0, maxDocuments);
  }

  const plannedDocuments = input.plan?.filters
    ? filterDocumentsByEvidenceFields({
        documents: input.allDocuments,
        filters: input.plan.filters,
        folders: input.folders,
      })
    : [];
  const scoredEvidence = uniqueDocumentsById([
    ...plannedDocuments,
    ...input.allDocuments,
  ])
    .filter(isUsableDocumentEvidence)
    .map((document) => ({
      document,
      score: scoreDocumentEvidence(document, input.question),
    }))
    .filter((item) => item.score >= 50)
    .sort((left, right) => right.score - left.score);

  if (scoredEvidence.length) {
    const bestScore = scoredEvidence[0].score;
    const cutoff = Math.max(50, bestScore - 10);

    return scoredEvidence
      .filter((item) => item.score >= cutoff)
      .map((item) => item.document)
      .slice(0, maxDocuments);
  }

  return uniqueDocumentsById([
    ...plannedDocuments.filter(isUsableDocumentEvidence),
    ...(input.vectorDocuments || []).filter(isUsableDocumentEvidence),
  ]).slice(0, maxDocuments);
}
