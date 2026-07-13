export type FolderAssignmentFolder = {
  id: string;
  name: string;
};

export type FolderAssignmentDocument = {
  id: string;
  folderId: string | null;
  title: string;
  category: string | null;
  tags?: string[] | null;
};

export const ASSIGNABLE_DOCUMENT_STATUSES = ["processing", "ready"] as const;

const GENERIC_FOLDER_KEYS = new Set([
  "general",
  "sin categoria",
  "sin categoría",
  "uncategorized",
  "other",
  "otros",
]);

export function normalizeFolderKey(value: string) {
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

function cleanFolderName(value: string) {
  const trimmed = value.trim();
  let output = "";
  let previousWasSpace = true;

  for (const character of trimmed) {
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

  return output.trim().slice(0, 60);
}

export function stableFolderNameForDocument(input: {
  title?: string | null;
  category?: string | null;
  tags?: string[] | null;
  text?: string | null;
}) {
  const category = cleanFolderName(input.category || "");
  const normalizedCategory = normalizeFolderKey(category);

  if (!category || GENERIC_FOLDER_KEYS.has(normalizedCategory)) {
    return null;
  }

  return category;
}

function matchesExistingFolder(folderName: string, targetFolderName: string) {
  const normalizedFolder = normalizeFolderKey(folderName);
  const normalizedTarget = normalizeFolderKey(targetFolderName);

  return (
    normalizedFolder === normalizedTarget ||
    normalizedFolder.includes(normalizedTarget) ||
    normalizedTarget.includes(normalizedFolder)
  );
}

export function chooseFolderAssignment(input: {
  category?: string | null;
  existingFolders: FolderAssignmentFolder[];
  tags?: string[] | null;
  text?: string | null;
  title?: string | null;
}):
  | { kind: "none"; reason: string }
  | { kind: "reuse"; folderId: string; folderName: string; reason: string }
  | { kind: "create"; folderName: string; reason: string } {
  const stableFolderName = stableFolderNameForDocument(input);

  if (!stableFolderName) {
    return {
      kind: "none",
      reason:
        "La categoría del documento es genérica; no se crea carpeta automática.",
    };
  }

  const existing = input.existingFolders.find((folder) =>
    matchesExistingFolder(folder.name, stableFolderName),
  );

  if (existing) {
    return {
      kind: "reuse",
      folderId: existing.id,
      folderName: existing.name,
      reason: `Se reutiliza la carpeta existente compatible con ${stableFolderName}.`,
    };
  }

  return {
    kind: "create",
    folderName: stableFolderName,
    reason: `Se crea una carpeta desde la categoría inferida por IA: ${stableFolderName}.`,
  };
}

export function similarUnfiledDocumentIds(input: {
  currentDocumentId: string;
  documents: FolderAssignmentDocument[];
  targetFolderName: string;
}) {
  return input.documents
    .filter((document) => document.id !== input.currentDocumentId)
    .filter((document) => !document.folderId)
    .filter(
      (document) =>
        stableFolderNameForDocument({
          title: document.title,
          category: document.category,
          tags: document.tags,
        }) === input.targetFolderName,
    )
    .map((document) => document.id);
}

export function documentIdsForFolderAssignment(
  input: Parameters<typeof similarUnfiledDocumentIds>[0],
) {
  return [input.currentDocumentId, ...similarUnfiledDocumentIds(input)];
}
