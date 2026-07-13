import {
  type AskDocumentsInput,
  askDocumentsInputSchema,
  type DocusChatMessage,
  type DocusDocumentRecord,
  type UploadDocumentInput,
  uploadDocumentInputSchema,
} from "./schemas";

const DEMO_ORGANIZATION_ID = "org_demo";

const now = () => new Date().toISOString();

function normalize(value: string) {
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

const tokenize = (value: string) =>
  normalize(value)
    .split(" ")
    .filter((token) => token.length > 2);

function titleFromFileName(fileName: string) {
  const withoutExtension = fileName.includes(".")
    ? fileName.slice(0, fileName.lastIndexOf("."))
    : fileName;
  let output = "";
  let previousWasSpace = true;

  for (const character of withoutExtension) {
    const isSeparator =
      character === "-" || character === "_" || character.trim() === "";

    if (isSeparator) {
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

const inferCategory = (_text?: string) => "General";

const inferTags = (_text?: string) => [] as string[];

const summarize = (text: string, fallbackTitle: string) => {
  const clean = normalize(text);

  if (!clean) {
    return `Documento ${fallbackTitle} listo para búsqueda y chat.`;
  }

  return clean.length > 150 ? `${clean.slice(0, 147)}...` : clean;
};

const seedDocuments: DocusDocumentRecord[] = [
  {
    id: "doc_luz_junio",
    organizationId: DEMO_ORGANIZATION_ID,
    folderId: "folder_servicios",
    uploadedBy: "Jefferson López",
    title: "Recibo de luz — junio 2026",
    description: "Factura mensual de energía detectada por OCR.",
    category: "Servicios",
    tags: ["luz", "factura", "hogar"],
    status: "ready",
    visibility: "organization",
    fileType: "pdf",
    originalFilePath: "demo/org_demo/doc_luz_junio/original.pdf",
    processedFilePath: "demo/org_demo/doc_luz_junio/processed.pdf",
    thumbnailPath: null,
    extractedText:
      "Recibo de luz de junio 2026. Fecha de pago detectada: 12 de junio de 2026. Servicio de electricidad para el hogar.",
    aiSummary: "Pago de energía correspondiente a junio de 2026.",
    detectedDate: "2026-06-12",
    allowDownload: true,
    isFavorite: true,
    createdAt: "2026-06-13T00:00:00.000Z",
    updatedAt: "2026-06-13T00:00:00.000Z",
    pages: 2,
  },
  {
    id: "doc_agua_mayo",
    organizationId: DEMO_ORGANIZATION_ID,
    folderId: "folder_servicios",
    uploadedBy: "María Torres",
    title: "Factura de agua — mayo 2026",
    description: "Documento escaneado desde imagen y convertido a PDF.",
    category: "Servicios",
    tags: ["agua", "recibo", "ocr"],
    status: "ready",
    visibility: "private",
    fileType: "image",
    originalFilePath: "demo/org_demo/doc_agua_mayo/original.jpg",
    processedFilePath: "demo/org_demo/doc_agua_mayo/processed.pdf",
    thumbnailPath: null,
    extractedText:
      "Factura de agua de mayo 2026. Recibo escaneado para servicios del hogar.",
    aiSummary: "Factura de agua de mayo disponible para consulta.",
    detectedDate: "2026-05-28",
    allowDownload: false,
    isFavorite: false,
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
    pages: 1,
  },
];

const seedMessages: DocusChatMessage[] = [
  {
    id: "msg_1",
    sessionId: "demo-session",
    organizationId: DEMO_ORGANIZATION_ID,
    role: "user",
    content: "¿Cuándo pagué la luz?",
    createdAt: "2026-07-02T00:00:00.000Z",
    references: [],
  },
  {
    id: "msg_2",
    sessionId: "demo-session",
    organizationId: DEMO_ORGANIZATION_ID,
    role: "assistant",
    content:
      "Encontré el recibo de luz con fecha detectada del 12 de junio de 2026.",
    createdAt: "2026-07-02T00:00:01.000Z",
    references: [
      { documentId: "doc_luz_junio", page: 1, relevanceScore: 0.92 },
    ],
  },
];

type DocusStore = {
  documents: DocusDocumentRecord[];
  messages: DocusChatMessage[];
};

const STORE_VERSION = 1;

const globalForDocusAI = globalThis as typeof globalThis & {
  docusaiStore?: DocusStore;
};

const getStorePath = () => {
  const root = process.env.DOCUSAI_DATA_DIR || `${process.cwd()}/.data/docusai`;

  return `${root}/store.json`;
};

const cloneSeedStore = (): DocusStore => ({
  documents: [...seedDocuments],
  messages: [...seedMessages],
});

const loadPersistedStore = (): DocusStore => {
  if (typeof window !== "undefined") {
    return cloneSeedStore();
  }

  try {
    const fs = require("node:fs") as typeof import("node:fs");
    const storePath = getStorePath();

    if (!fs.existsSync(storePath)) {
      return cloneSeedStore();
    }

    const parsed = JSON.parse(fs.readFileSync(storePath, "utf8")) as {
      version?: number;
      documents?: DocusDocumentRecord[];
      messages?: DocusChatMessage[];
    };

    return {
      documents: parsed.documents?.length
        ? parsed.documents
        : [...seedDocuments],
      messages: parsed.messages?.length ? parsed.messages : [...seedMessages],
    };
  } catch {
    return cloneSeedStore();
  }
};

const persistStore = (store: DocusStore) => {
  if (typeof window !== "undefined") {
    return;
  }

  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  const storePath = getStorePath();

  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  fs.writeFileSync(
    storePath,
    JSON.stringify({ version: STORE_VERSION, ...store }, null, 2),
  );
};

const getStore = () => {
  globalForDocusAI.docusaiStore ??= loadPersistedStore();

  return globalForDocusAI.docusaiStore;
};

export function resetDocusaiStoreForTests() {
  globalForDocusAI.docusaiStore = cloneSeedStore();
  persistStore(globalForDocusAI.docusaiStore);
}

export function listDocuments(organizationId = DEMO_ORGANIZATION_ID) {
  return getStore().documents.filter(
    (document) => document.organizationId === organizationId,
  );
}

export function listMessages(
  organizationId = DEMO_ORGANIZATION_ID,
  sessionId = "demo-session",
) {
  return getStore().messages.filter(
    (message) =>
      message.organizationId === organizationId &&
      message.sessionId === sessionId,
  );
}

export function uploadDocument(rawInput: UploadDocumentInput) {
  const input = uploadDocumentInputSchema.parse(rawInput);
  const createdAt = now();
  const title = titleFromFileName(input.fileName) || input.fileName;
  const extractedText =
    input.extractedText?.trim() ||
    `Documento subido: ${title}. Tipo ${input.fileType}. Archivo listo para OCR y embeddings.`;
  const category = inferCategory(`${title} ${extractedText}`);
  const tags = inferTags(`${title} ${extractedText}`);
  const id = `doc_${crypto.randomUUID()}`;

  const document: DocusDocumentRecord = {
    id,
    organizationId: input.organizationId,
    folderId: null,
    uploadedBy: input.uploadedBy,
    title,
    description: `Archivo ${input.mimeType} de ${Math.round(input.size / 1024)} KB.`,
    category,
    tags,
    status: "ready",
    visibility: "organization",
    fileType: input.fileType,
    originalFilePath:
      input.originalFilePath ||
      `${input.organizationId}/${id}/${input.fileName}`,
    processedFilePath:
      input.fileType === "image"
        ? `${input.organizationId}/${id}/processed.pdf`
        : null,
    thumbnailPath: null,
    extractedText,
    aiSummary: summarize(extractedText, title),
    detectedDate: null,
    allowDownload: true,
    isFavorite: false,
    createdAt,
    updatedAt: createdAt,
    pages: 1,
  };

  const store = getStore();
  store.documents.unshift(document);
  persistStore(store);
  return document;
}

export function searchDocuments(
  question: string,
  organizationId = DEMO_ORGANIZATION_ID,
) {
  const questionTokens = new Set(tokenize(question));

  return listDocuments(organizationId)
    .map((document) => {
      const haystack = tokenize(
        `${document.title} ${document.description} ${document.category} ${document.tags.join(
          " ",
        )} ${document.extractedText} ${document.aiSummary}`,
      );
      const matches = haystack.filter((token) => questionTokens.has(token));
      const score = matches.length / Math.max(questionTokens.size, 1);

      return { document, score };
    })
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 4);
}

export function askDocuments(rawInput: AskDocumentsInput) {
  const input = askDocumentsInputSchema.parse(rawInput);
  const store = getStore();
  const createdAt = now();
  const matches = searchDocuments(input.question, input.organizationId);

  const userMessage: DocusChatMessage = {
    id: `msg_${crypto.randomUUID()}`,
    sessionId: input.sessionId,
    organizationId: input.organizationId,
    role: "user",
    content: input.question,
    createdAt,
    references: [],
  };

  const references = matches.map(({ document, score }) => ({
    documentId: document.id,
    page: 1,
    relevanceScore: Math.min(0.99, Math.max(0.2, score)),
  }));

  const content = matches.length
    ? `Encontré ${matches.length} documento(s) relacionado(s): ${matches
        .map(({ document }) => document.title)
        .join(", ")}. Respondo solo con documentos de esta organización: ${
        matches[0]?.document.aiSummary
      }`
    : "No encontré documentos relacionados en esta organización. Sube un PDF, una foto o escanea un documento para poder responder con contexto real.";

  const assistantMessage: DocusChatMessage = {
    id: `msg_${crypto.randomUUID()}`,
    sessionId: input.sessionId,
    organizationId: input.organizationId,
    role: "assistant",
    content,
    createdAt: now(),
    references,
  };

  store.messages.push(userMessage, assistantMessage);
  persistStore(store);

  return {
    messages: [userMessage, assistantMessage],
    relatedDocuments: matches.map(({ document }) => document),
  };
}

export function getDocumentById(documentId: string) {
  return getStore().documents.find((document) => document.id === documentId);
}

export function updateMessageContent(messageId: string, content: string) {
  const store = getStore();
  const message = store.messages.find((item) => item.id === messageId);

  if (!message) {
    return null;
  }

  message.content = content;
  persistStore(store);

  return message;
}

export function updateDocumentFilePath(
  documentId: string,
  originalFilePath: string,
) {
  const store = getStore();
  const document = store.documents.find((item) => item.id === documentId);

  if (!document) {
    return null;
  }

  document.originalFilePath = originalFilePath;
  document.updatedAt = now();
  persistStore(store);

  return document;
}

export function getDocumentByShareToken(token: string) {
  const normalizedDocumentId = token.startsWith("share_")
    ? `doc_${token.slice("share_".length)}`
    : token;

  return getStore().documents.find(
    (document) =>
      document.id === normalizedDocumentId ||
      `share_${Array.from(document.id)
        .map((character) => {
          const code = character.charCodeAt(0);
          const isNumber = code >= 48 && code <= 57;
          const isUppercase = code >= 65 && code <= 90;
          const isLowercase = code >= 97 && code <= 122;

          return isNumber || isUppercase || isLowercase ? character : "_";
        })
        .join("")}` === token,
  );
}

export const demoOrganizationId = DEMO_ORGANIZATION_ID;
