export type PageText = { page: number; text: string };

const DEFAULT_METADATA_EVIDENCE_CHARACTERS = 4000;
const DEFAULT_EMBEDDING_CHUNK_CHARACTERS = 2000;
const DEFAULT_EMBEDDING_MAX_CHUNKS = 40;
const DEFAULT_EMBEDDING_TOTAL_CHARACTERS = 60_000;

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function takeSegment(text: string, start: number, length: number) {
  return normalizeWhitespace(text.slice(start, start + length));
}

function trimToBudget(value: string, maxCharacters: number) {
  return value.length > maxCharacters ? value.slice(0, maxCharacters) : value;
}

export function buildMetadataEvidence(input: {
  text: string;
  userContext?: string | null;
  maxCharacters?: number;
}) {
  const maxCharacters = Math.max(
    1,
    input.maxCharacters || DEFAULT_METADATA_EVIDENCE_CHARACTERS,
  );
  const cleanText = normalizeWhitespace(input.text);
  const cleanUserContext = normalizeWhitespace(input.userContext || "");
  const sections: string[] = [];

  if (cleanUserContext) {
    sections.push(`Contexto del usuario: ${cleanUserContext}`);
  }

  if (!cleanText) {
    return trimToBudget(sections.join("\n\n"), maxCharacters);
  }

  const remainingBudget = Math.max(
    300,
    maxCharacters - sections.join("\n\n").length - 24,
  );

  if (cleanText.length <= remainingBudget) {
    sections.push(`Contenido extraído: ${cleanText}`);
    return trimToBudget(sections.join("\n\n"), maxCharacters);
  }

  const segmentBudget = Math.max(80, Math.floor((remainingBudget - 42) / 3));
  const middleStart = Math.max(
    0,
    Math.floor(cleanText.length / 2 - segmentBudget / 2),
  );
  const finalStart = Math.max(0, cleanText.length - segmentBudget);

  sections.push(`Inicio: ${takeSegment(cleanText, 0, segmentBudget)}`);
  sections.push(`Medio: ${takeSegment(cleanText, middleStart, segmentBudget)}`);
  sections.push(`Final: ${takeSegment(cleanText, finalStart, segmentBudget)}`);

  return trimToBudget(sections.join("\n\n"), maxCharacters);
}

function splitTextIntoChunks(text: string, maxChunkCharacters: number) {
  const cleanText = normalizeWhitespace(text);
  const chunks: string[] = [];

  for (let index = 0; index < cleanText.length; index += maxChunkCharacters) {
    const chunk = cleanText.slice(index, index + maxChunkCharacters).trim();

    if (chunk) {
      chunks.push(chunk);
    }
  }

  return chunks;
}

export function buildEmbeddingChunks(input: {
  pageTexts: PageText[];
  maxChunkCharacters?: number;
  maxChunks?: number;
  maxTotalCharacters?: number;
}) {
  const maxChunkCharacters = Math.max(
    1,
    input.maxChunkCharacters || DEFAULT_EMBEDDING_CHUNK_CHARACTERS,
  );
  const maxChunks = Math.max(
    1,
    input.maxChunks || DEFAULT_EMBEDDING_MAX_CHUNKS,
  );
  const maxTotalCharacters = Math.max(
    maxChunkCharacters,
    input.maxTotalCharacters || DEFAULT_EMBEDDING_TOTAL_CHARACTERS,
  );
  const chunks: PageText[] = [];
  let usedCharacters = 0;

  for (const page of input.pageTexts) {
    const pageChunks = splitTextIntoChunks(page.text, maxChunkCharacters);

    for (const chunk of pageChunks) {
      if (chunks.length >= maxChunks || usedCharacters >= maxTotalCharacters) {
        return chunks;
      }

      const remainingCharacters = maxTotalCharacters - usedCharacters;
      const text = chunk.slice(0, remainingCharacters).trim();

      if (!text) {
        continue;
      }

      chunks.push({ page: page.page, text });
      usedCharacters += text.length;
    }
  }

  return chunks;
}
