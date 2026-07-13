import { openai } from "@ai-sdk/openai";
import { generateText, streamText, toTextStream } from "ai";

import type { DocusDocumentRecord } from "./schemas";
import { buildMetadataEvidence } from "./text-budgeting";

type DocumentMetadata = {
  title: string;
  description: string;
  category: string;
  tags: string[];
  summary: string;
  detectedLanguage: string | null;
  extractedText: string;
  pageTexts: Array<{ page: number; text: string }>;
};

const neutralDocumentTitle = "Documento sin título";
const neutralDocumentDescription = "Documento listo para consulta en DocusAI.";

function normalizeLanguagePreference(value: string | null | undefined) {
  const language = (value || "").split(",")[0]?.trim().split(";")[0]?.trim();

  return language || "es";
}

function normalizeMetadataText(value: unknown, maxLength: number) {
  if (typeof value !== "string") {
    return "";
  }

  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? clean.slice(0, maxLength) : clean;
}

function normalizeTags(value: unknown) {
  return Array.isArray(value)
    ? value
        .filter((tag): tag is string => typeof tag === "string")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 8)
    : [];
}

const fallbackMetadata = (input: {
  extractedText?: string;
  pages?: number;
}): DocumentMetadata => {
  const extractedText = (input.extractedText || "").trim();

  return {
    title: neutralDocumentTitle,
    description: neutralDocumentDescription,
    category: "General",
    tags: [],
    summary: neutralDocumentDescription,
    detectedLanguage: null,
    extractedText,
    pageTexts: extractedText
      ? [{ page: 1, text: extractedText }]
      : Array.from({ length: input.pages || 1 }, (_, index) => ({
          page: index + 1,
          text: "",
        })),
  };
};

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
    throw new Error("La IA no devolvió JSON válido.");
  }

  return JSON.parse(
    candidate.slice(start, end + 1),
  ) as Partial<DocumentMetadata>;
}

const normalizeMetadata = (
  raw: Partial<DocumentMetadata>,
  _fallbackTitle: string,
): DocumentMetadata => {
  const pageTexts = Array.isArray(raw.pageTexts)
    ? raw.pageTexts
        .map((page, index) => ({
          page:
            typeof page?.page === "number" && Number.isFinite(page.page)
              ? Math.max(1, Math.floor(page.page))
              : index + 1,
          text: typeof page?.text === "string" ? page.text.trim() : "",
        }))
        .filter((page) => page.text)
    : [];
  const extractedText =
    typeof raw.extractedText === "string" && raw.extractedText.trim()
      ? raw.extractedText.trim()
      : pageTexts
          .map((page) => page.text)
          .join("\n\n")
          .trim();
  const title = normalizeMetadataText(raw.title, 120) || neutralDocumentTitle;
  const description =
    normalizeMetadataText(raw.description, 500) || neutralDocumentDescription;
  const summary = normalizeMetadataText(raw.summary, 280) || description;
  const category = normalizeMetadataText(raw.category, 80) || "General";
  const detectedLanguage =
    normalizeMetadataText(raw.detectedLanguage, 32) || null;

  return {
    title,
    description,
    category,
    tags: normalizeTags(raw.tags),
    summary,
    detectedLanguage,
    extractedText,
    pageTexts: pageTexts.length
      ? pageTexts
      : extractedText
        ? [{ page: 1, text: extractedText }]
        : [],
  };
};

export async function generateDocumentMetadata(input: {
  fileName: string;
  mimeType: string;
  bytes?: ArrayBuffer;
  fallbackTitle: string;
  appLanguage?: string | null;
  extractedText?: string;
  userContext?: string | null;
  pages?: number;
}) {
  const appLanguage = normalizeLanguagePreference(input.appLanguage);
  const cleanText = (input.extractedText || "").replace(/\s+/g, " ").trim();
  const cleanUserContext = (input.userContext || "")
    .replace(/\s+/g, " ")
    .trim();
  const metadataEvidence = buildMetadataEvidence({
    text: cleanText,
    userContext: cleanUserContext,
    maxCharacters: Number(process.env.DOCUSAI_METADATA_MAX_CHARS || 4000),
  });

  if (!process.env.OPENAI_API_KEY || !metadataEvidence) {
    return fallbackMetadata({
      extractedText: cleanText,
      pages: input.pages,
    });
  }

  try {
    const { text } = await generateText({
      model: openai(
        process.env.OPENAI_DOCUMENT_MODEL ||
          process.env.OPENAI_MODEL ||
          "gpt-5.5",
      ),
      system:
        "You are DocusAI. You generate document metadata. Do not invent facts: use only the document evidence and the user's context. The title, description, category, tags, and summary fields must be plain, human, synthesized text; never copy raw Markdown into those fields. CRITICAL: output human metadata in the dominant language of the document evidence. If the evidence is Spanish, every human metadata field must be Spanish; do not default to English.",
      prompt: `File: ${input.fileName}
MIME type: ${input.mimeType}
Pages: ${input.pages || 1}
Fallback title: ${input.fallbackTitle}
Preferred app language when the document language is unclear: ${appLanguage}

Technical file name. Do NOT use it as the title unless it is clearly descriptive:
${input.fileName}

Optional user context:
${cleanUserContext || "Not provided."}

Representative document sample for metadata generation; this is NOT necessarily the full document:
${metadataEvidence}

Return ONLY valid JSON with this exact shape:
{
  "title": "short, specific, human title in plain text",
  "description": "synthesized 1-2 sentence description in plain text",
  "category": "short broad workspace category in plain text, suitable as a folder name",
  "tags": ["tag-1", "tag-2"],
  "summary": "brief factual summary in plain text",
  "detectedLanguage": "BCP-47 language code such as es, en, fr, or null",
  "extractedText": "all received text, without inventing",
  "pageTexts": []
}
Rules:
- Detect the document's dominant language using the sample and context before writing metadata.
- detectedLanguage must be the dominant document language as a short BCP-47 code when clear, otherwise null.
- Generate title, description, category, tags, and summary in the document's dominant language when it is clear.
- category must be a short broad workspace category suitable as a folder name; avoid overly specific one-document category sentences.
- If the sample contains Spanish words such as factura, venta, NIT, cliente, vendedor, total, fecha, resolución, Colombia, or producto, treat Spanish as the dominant language unless the rest of the sample clearly proves otherwise.
- If the document mixes languages, use the dominant language of the content.
- If the document language cannot be detected confidently, use the preferred app language: ${appLanguage}.
- NEVER write English descriptions such as "Document detailing..." for a Spanish invoice or Spanish business document.
- Do not translate proper names, identifiers, institutions, addresses, codes, amounts, or dates.
- title, description, category, tags, and summary are human metadata: synthesize, do not copy the document verbatim.
- Do not include Markdown, # headings, tables, bullets, code, or formatting in title/description/summary/category/tags.
- extractedText must preserve the received text.
- Do not invent facts.
- If the text/context is insufficient, use a neutral title.
- Do NOT copy the technical file name as the title unless it is truly descriptive of the content; if the content has a heading or clear topic, generate a title from that content.
- Do not include markdown outside the JSON.`,
    });

    return normalizeMetadata(parseJsonObject(text), input.fallbackTitle);
  } catch {
    return fallbackMetadata({
      extractedText: cleanText,
      pages: input.pages,
    });
  }
}

export const normalizeDocumentMetadataForTests = normalizeMetadata;

export async function generateChatSessionMetadata(input: {
  question: string;
  documents: DocusDocumentRecord[];
}) {
  const fallbackTitle = input.question.replace(/\s+/g, " ").trim().slice(0, 80);
  const fallbackDescription = input.documents.length
    ? `Conversación sobre ${input.documents
        .map((document) => document.title)
        .slice(0, 3)
        .join(", ")}.`
    : "Conversación sin documentos relacionados todavía.";

  if (!process.env.OPENAI_API_KEY) {
    return {
      title: fallbackTitle || "Nueva conversación",
      description: fallbackDescription,
    };
  }

  const documentsContext = input.documents
    .map(
      (document, index) =>
        `[${index + 1}] ${document.title}\nSummary: ${document.aiSummary}\nText: ${document.extractedText.slice(0, 1600)}`,
    )
    .join("\n\n");

  try {
    const { text } = await generateText({
      model: openai(process.env.OPENAI_MODEL || "gpt-5.5"),
      system:
        "You are DocusAI. You generate short titles and descriptions for conversation history. Match the language of the user's initial question. Do not invent facts.",
      prompt: `User's initial question:
${input.question}

Related documents:
${documentsContext || "No related documents."}

Return ONLY valid JSON with this exact shape:
{
  "title": "short, human, specific title of at most 8 words",
  "description": "clear 1-sentence description of what this conversation is about"
}
Rules: do not use markdown; do not invent facts; if there are documents, mention the topic, not a long list of files.`,
    });
    const raw = parseJsonObject(text) as Partial<{
      title: string;
      description: string;
    }>;
    const title =
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim().slice(0, 90)
        : fallbackTitle || "Nueva conversación";
    const description =
      typeof raw.description === "string" && raw.description.trim()
        ? raw.description.trim().slice(0, 220)
        : fallbackDescription;

    return { title, description };
  } catch {
    return {
      title: fallbackTitle || "Nueva conversación",
      description: fallbackDescription,
    };
  }
}

function formatDocumentEvidence(document: DocusDocumentRecord, index: number) {
  const metadata = [
    `Title: ${document.title}`,
    document.originalFileName
      ? `Original file name: ${document.originalFileName}`
      : null,
    `File type: ${document.fileType}`,
    `Status: ${document.status}`,
    `Category: ${document.category || "Uncategorized"}`,
    document.tags.length ? `Tags: ${document.tags.join(", ")}` : null,
    `Pages: ${document.pages}`,
    document.fileSizeBytes ? `Size bytes: ${document.fileSizeBytes}` : null,
    `Uploaded at: ${document.createdAt}`,
    document.detectedDate ? `Document date: ${document.detectedDate}` : null,
    document.detectedLanguage
      ? `Detected language: ${document.detectedLanguage}`
      : null,
    document.description ? `Description: ${document.description}` : null,
    document.aiSummary ? `Summary: ${document.aiSummary}` : null,
  ].filter(Boolean);

  return [
    `[${index + 1}] ${document.title}`,
    "Document metadata:",
    ...metadata.map((item) => `- ${item}`),
    "Document content:",
    document.extractedText || "No extracted text available.",
  ].join("\n");
}

const documentAnswerSystemPrompt = [
  "You are DocusAI, an expert assistant that explains documents clearly and helpfully for non-technical users.",
  "ALWAYS answer in the same language the user writes in, as a natural human explanation inside a chat.",
  "You may use simple Markdown when it improves readability: paragraphs, lists, numbering, and short bold emphasis.",
  "Do not use tables unless the user asks to compare data. Do not use code blocks for normal documents.",
  "If you enumerate exercises or steps, use valid and complete Markdown lists without cutting words.",
  "Keep paragraphs short, clear, and easy to read.",
  "Do not invent facts. Use only the provided document context. If information is missing, say so clearly.",
  "Be proactive: besides answering the question, mention important document data related to the query, such as dates, totals, names, license plates, numbers, statuses, expirations, or relevant alerts when they exist.",
  "If the document is in another language, preserve proper names and exact data, but explain the answer in the user's language.",
  "If there are multiple documents, explain which document each fact comes from using the document title in normal text.",
  "Available documents include both Document metadata and Document content. Treat both as internal document evidence.",
  "Do NOT dump metadata by default. Use metadata silently to identify the right document and answer only the user’s actual request.",
  "Only include metadata fields such as file type, size, status, pages, upload date, folder, category, tags, or title when the user explicitly asks for those details or they are essential to disambiguate documents.",
  "When the user asks about file type, size, status, pages, upload date, folder, category, tags, or title, answer from Document metadata and still cite/show the matched document through the normal document references.",
  "When the user asks to find, look for, locate, buscar, encontrar, or show a specific document and Available documents are provided, confirm the matched document briefly and summarize what the document contains using Document content. Do not list file metadata unless the user asked for metadata.",
].join(" ");

export async function generateDocumentAnswer(input: {
  question: string;
  documents: DocusDocumentRecord[];
  documentScope?: "automatic" | "selected";
  workspaceContext?: string;
  workspacePolicy?: string;
}) {
  if (!input.documents.length && !input.workspaceContext) {
    return "Todavía no encuentro documentos con texto suficiente para responder. Sube o publica un documento primero y vuelve a preguntar.";
  }

  if (!process.env.OPENAI_API_KEY) {
    return "La IA todavía no está configurada. Falta configurar OPENAI_API_KEY para poder responder preguntas sobre tus documentos.";
  }

  const context = input.documents
    .map((document, index) => formatDocumentEvidence(document, index))
    .join("\n\n");
  const workspaceContext = input.workspaceContext
    ? `\n\n${input.workspaceContext}`
    : "";
  const workspacePolicy = input.workspacePolicy
    ? `\n\n${input.workspacePolicy}`
    : "";
  const documentScope =
    input.documentScope === "selected"
      ? "\n\nDocument scope: The user explicitly selected the available document(s). Answer document questions using ONLY the Available documents section. Do not use workspace inventory or related documents as evidence for document facts."
      : "\n\nDocument scope: No document was explicitly selected. You may use the retrieved Available documents and workspace context.";

  try {
    const { text } = await generateText({
      model: openai(process.env.OPENAI_MODEL || "gpt-5.5"),
      system: `${documentAnswerSystemPrompt}${workspacePolicy}${documentScope}`,
      prompt: `User question: ${input.question}${workspaceContext}\n\nAvailable documents:\n${context}\n\nAnswer clearly, use simple Markdown if it improves readability, use workspace context for account/workspace/inventory questions, and highlight important document content related to the question. Do not include metadata fields unless requested.`,
    });

    return (
      text.trim() ||
      "No encontré una respuesta útil con los documentos disponibles."
    );
  } catch {
    return "No pude generar una respuesta en este momento. Intenta de nuevo en unos segundos.";
  }
}

function textToStream(text: string) {
  return new ReadableStream<string>({
    start(controller) {
      controller.enqueue(text);
      controller.close();
    },
  });
}

export function streamDocumentAnswer(input: {
  question: string;
  documents: DocusDocumentRecord[];
  documentScope?: "automatic" | "selected";
  workspaceContext?: string;
  workspacePolicy?: string;
}) {
  if (!input.documents.length && !input.workspaceContext) {
    return textToStream(
      "Todavía no encuentro documentos con texto suficiente para responder. Sube o publica un documento primero y vuelve a preguntar.",
    );
  }

  if (!process.env.OPENAI_API_KEY) {
    return textToStream(
      "La IA todavía no está configurada. Falta configurar OPENAI_API_KEY para poder responder preguntas sobre tus documentos.",
    );
  }

  const context = input.documents
    .map((document, index) => formatDocumentEvidence(document, index))
    .join("\n\n");
  const workspaceContext = input.workspaceContext
    ? `\n\n${input.workspaceContext}`
    : "";
  const workspacePolicy = input.workspacePolicy
    ? `\n\n${input.workspacePolicy}`
    : "";
  const documentScope =
    input.documentScope === "selected"
      ? "\n\nDocument scope: The user explicitly selected the available document(s). Answer document questions using ONLY the Available documents section. Do not use workspace inventory or related documents as evidence for document facts."
      : "\n\nDocument scope: No document was explicitly selected. You may use the retrieved Available documents and workspace context.";

  const result = streamText({
    model: openai(process.env.OPENAI_MODEL || "gpt-5.5"),
    system: `${documentAnswerSystemPrompt}${workspacePolicy}${documentScope}`,
    prompt: `User question: ${input.question}${workspaceContext}\n\nAvailable documents:\n${context}\n\nAnswer clearly, use simple Markdown if it improves readability, use workspace context for account/workspace/inventory questions, and highlight important document content related to the question. Do not include metadata fields unless requested.`,
  });

  return toTextStream({ stream: result.stream });
}
