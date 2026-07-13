import { PDFDocument } from "pdf-lib";

import { generateDocumentMetadata } from "./ai";
import { withTimeout } from "./timeouts";

export const titleFromFileName = (fileName: string) =>
  fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

type PageText = { page: number; text: string };

const plainTextExtensions = new Set(["txt", "md", "csv", "rtf"]);
const officeExtensions = new Set(["docx", "xlsx", "pptx"]);
const MIN_USEFUL_PAGE_TEXT_CHARACTERS = 20;
const MAX_SCANNED_PDF_OCR_PAGES = 8;

function getFileExtension(fileName: string) {
  return fileName.split(".").pop()?.toLowerCase() || "";
}

const normalizeText = (text: string) => text.replace(/\s+/g, " ").trim();

function copyArrayBuffer(bytes: ArrayBuffer) {
  return bytes.slice(0);
}

async function loadPdfJs() {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ]);

  (
    globalThis as typeof globalThis & {
      pdfjsWorker?: typeof worker;
    }
  ).pdfjsWorker = worker;

  return pdfjs;
}

const stripRtf = (value: string) =>
  normalizeText(
    value
      .replace(/\\'[0-9a-fA-F]{2}/g, " ")
      .replace(/\\[a-zA-Z]+-?\d* ?/g, " ")
      .replace(/[{}]/g, " "),
  );

function extractXmlText(xml: string) {
  if (!xml.trim()) {
    return "";
  }

  const text = xml
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

  return normalizeText(text);
}

async function loadZip(bytes: ArrayBuffer) {
  const { default: JSZip } = await import("jszip");
  return JSZip.loadAsync(bytes);
}

async function extractTextFromPlainBytes(input: {
  bytes: ArrayBuffer;
  fileName: string;
}) {
  const rawText = new TextDecoder().decode(input.bytes);
  return getFileExtension(input.fileName) === "rtf"
    ? stripRtf(rawText)
    : normalizeText(rawText);
}

async function extractTextFromDocx(input: { bytes: ArrayBuffer }) {
  const zip = await loadZip(input.bytes);
  const documentXml = await zip.file("word/document.xml")?.async("text");
  return documentXml ? extractXmlText(documentXml) : "";
}

async function extractTextFromXlsx(input: { bytes: ArrayBuffer }) {
  const zip = await loadZip(input.bytes);
  const sharedStringsXml = await zip
    .file("xl/sharedStrings.xml")
    ?.async("text");
  const sharedStrings = sharedStringsXml
    ? Array.from(sharedStringsXml.matchAll(/<si[\s\S]*?<\/si>/g)).map((match) =>
        extractXmlText(match[0]),
      )
    : [];
  const sheetFiles = Object.keys(zip.files)
    .filter((path) => /^xl\/worksheets\/sheet\d+\.xml$/.test(path))
    .sort((left, right) =>
      left.localeCompare(right, undefined, { numeric: true }),
    );
  const texts: string[] = [];

  for (const path of sheetFiles) {
    const xml = await zip.file(path)?.async("text");

    if (!xml) {
      continue;
    }

    const cellTexts = Array.from(xml.matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g))
      .map((match) => {
        const attributes = match[1] || "";
        const body = match[2] || "";
        const inlineText = extractXmlText(body);
        const value = normalizeText(
          body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ||
            body.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ||
            "",
        );

        if (/\bt="s"/.test(attributes)) {
          return sharedStrings[Number(value)] || "";
        }

        if (/\bt="inlineStr"/.test(attributes)) {
          return inlineText;
        }

        return value;
      })
      .filter(Boolean);

    if (cellTexts.length) {
      const sheetNumber = path.match(/sheet(\d+)\.xml$/)?.[1] || "";
      texts.push(
        normalizeText(
          [`Hoja ${sheetNumber}`.trim(), cellTexts.join(" ")].join(": "),
        ),
      );
    }
  }

  return normalizeText(texts.join(" "));
}

async function extractTextFromPptx(input: { bytes: ArrayBuffer }) {
  const zip = await loadZip(input.bytes);
  const slideFiles = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort((left, right) =>
      left.localeCompare(right, undefined, { numeric: true }),
    );
  const texts: string[] = [];

  for (const path of slideFiles) {
    const xml = await zip.file(path)?.async("text");

    if (xml) {
      texts.push(extractXmlText(xml));
    }
  }

  return normalizeText(texts.join(" "));
}

async function extractTextFromOfficeUpload(input: {
  bytes: ArrayBuffer;
  fileName: string;
}) {
  const extension = getFileExtension(input.fileName);

  if (extension === "docx") {
    return extractTextFromDocx(input);
  }

  if (extension === "xlsx") {
    return extractTextFromXlsx(input);
  }

  if (extension === "pptx") {
    return extractTextFromPptx(input);
  }

  return "";
}

async function extractPageTextsFromPdf(input: {
  bytes: ArrayBuffer;
}): Promise<PageText[]> {
  try {
    const pdfjs = await loadPdfJs();
    const loadingParameters = {
      data: new Uint8Array(copyArrayBuffer(input.bytes)),
      disableWorker: true,
      useWorkerFetch: false,
    } as Parameters<typeof pdfjs.getDocument>[0] & { disableWorker: boolean };
    const loadingTask = pdfjs.getDocument(loadingParameters);
    const pdf = await loadingTask.promise;
    const pages: PageText[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = normalizeText(
        content.items
          .map((item) => ("str" in item ? String(item.str) : ""))
          .filter(Boolean)
          .join(" "),
      );

      pages.push({ page: pageNumber, text: pageText });
      page.cleanup();
    }

    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
    return pages;
  } catch {
    return [];
  }
}

async function getPdfPageCount(bytes: ArrayBuffer) {
  try {
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
    return pdf.getPageCount();
  } catch {
    return 1;
  }
}

function hasUsefulPdfText(pages: PageText[]) {
  return pages.some(
    (page) =>
      normalizeText(page.text).length >= MIN_USEFUL_PAGE_TEXT_CHARACTERS,
  );
}

async function renderPdfPageToPngBuffer(input: {
  bytes: ArrayBuffer;
  pageNumber: number;
  scale: number;
}) {
  const pdfjs = await loadPdfJs();
  const { createCanvas } = await import("@napi-rs/canvas");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(copyArrayBuffer(input.bytes)),
    disableWorker: true,
    useWorkerFetch: false,
  } as Parameters<typeof pdfjs.getDocument>[0] & { disableWorker: boolean });
  const pdf = await loadingTask.promise;

  try {
    const page = await pdf.getPage(input.pageNumber);
    const viewport = page.getViewport({ scale: input.scale });
    const canvas = createCanvas(
      Math.ceil(viewport.width),
      Math.ceil(viewport.height),
    );
    const canvasContext = canvas.getContext("2d");

    await page.render({
      canvas,
      canvasContext,
      viewport,
    } as unknown as Parameters<typeof page.render>[0]).promise;
    page.cleanup();

    return canvas.toBuffer("image/png");
  } finally {
    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
  }
}

export async function createPdfFirstPageCover(input: {
  bytes: ArrayBuffer;
  scale?: number;
}) {
  return renderPdfPageToPngBuffer({
    bytes: input.bytes,
    pageNumber: 1,
    scale: input.scale || Number(process.env.DOCUSAI_PDF_COVER_SCALE || 1.6),
  });
}

async function createOcrWorker() {
  const { createWorker } = await import("tesseract.js");

  return withTimeout(
    createWorker("spa+eng"),
    Number(process.env.DOCUSAI_OCR_WORKER_TIMEOUT_MS || 20000),
    "Inicialización OCR con Tesseract",
  );
}

async function extractTextFromImageWithVision(input: {
  bytes: Buffer | Uint8Array;
  mimeType: string;
}) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return "";
  }

  try {
    const response = await withTimeout(
      fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model:
            process.env.OPENAI_OCR_MODEL ||
            process.env.OPENAI_DOCUMENT_MODEL ||
            process.env.OPENAI_MODEL ||
            "gpt-4o-mini",
          messages: [
            {
              role: "system",
              content:
                "You are an OCR engine. Extract only the readable text visible in the image. Preserve the original language, line breaks when helpful, numbers, dates, names, totals, document identifiers, and labels. Do not describe the image. Do not invent missing text.",
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Extract all readable text from this document image. Return plain text only.",
                },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${input.mimeType};base64,${Buffer.from(
                      input.bytes,
                    ).toString("base64")}`,
                  },
                },
              ],
            },
          ],
          max_completion_tokens: Number(
            process.env.DOCUSAI_VISION_OCR_MAX_TOKENS || 2500,
          ),
        }),
      }),
      Number(process.env.DOCUSAI_VISION_OCR_TIMEOUT_MS || 45000),
      "OCR con visión",
    );

    if (!response.ok) {
      return "";
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    return normalizeText(payload.choices?.[0]?.message?.content || "");
  } catch {
    return "";
  }
}

async function recognizeImageBytes(
  bytes: Buffer | Uint8Array,
  mimeType = "image/png",
) {
  let worker: Awaited<ReturnType<typeof createOcrWorker>> | null = null;

  try {
    worker = await createOcrWorker();
    const result = await withTimeout(
      worker.recognize(Buffer.from(bytes)),
      Number(process.env.DOCUSAI_OCR_TIMEOUT_MS || 45000),
      "OCR con Tesseract",
    );

    return normalizeText(result.data.text || "");
  } catch (error) {
    const fallbackText = await extractTextFromImageWithVision({
      bytes,
      mimeType,
    });

    if (fallbackText) {
      return fallbackText;
    }

    throw error;
  } finally {
    if (worker) {
      await withTimeout(
        worker.terminate(),
        Number(process.env.DOCUSAI_OCR_TERMINATE_TIMEOUT_MS || 10000),
        "Cierre OCR con Tesseract",
      ).catch(() => {
        // Do not keep the document request stuck only because worker cleanup hung.
      });
    }
  }
}

async function extractTextFromScannedPdf(input: {
  bytes: ArrayBuffer;
  pages: number;
}): Promise<PageText[]> {
  if (process.env.DOCUSAI_ENABLE_OCR === "false") {
    return [];
  }

  const maxPages = Math.min(
    input.pages,
    Number(process.env.DOCUSAI_PDF_OCR_MAX_PAGES || MAX_SCANNED_PDF_OCR_PAGES),
  );
  const pageTexts: PageText[] = [];

  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
    const image = await withTimeout(
      renderPdfPageToPngBuffer({
        bytes: input.bytes,
        pageNumber,
        scale: Number(process.env.DOCUSAI_PDF_OCR_RENDER_SCALE || 1.8),
      }),
      Number(process.env.DOCUSAI_PDF_RENDER_TIMEOUT_MS || 30000),
      `Render PDF página ${pageNumber}`,
    );
    const text = await recognizeImageBytes(image, "image/png");

    pageTexts.push({ page: pageNumber, text });
  }

  return pageTexts;
}

export async function extractTextFromUpload(input: {
  bytes: ArrayBuffer;
  fileName?: string;
  mimeType: string;
}) {
  const pages = await extractPageTextsFromUpload(input);
  return normalizeText(pages.map((page) => page.text).join("\n\n"));
}

async function extractPageTextsFromUpload(input: {
  bytes: ArrayBuffer;
  fileName?: string;
  mimeType: string;
}): Promise<PageText[]> {
  const fileName = input.fileName || "documento";
  const extension = getFileExtension(fileName);

  if (
    input.mimeType.startsWith("text/") ||
    plainTextExtensions.has(extension)
  ) {
    const text = await extractTextFromPlainBytes({
      bytes: input.bytes,
      fileName,
    });

    return text ? [{ page: 1, text }] : [];
  }

  if (input.mimeType === "application/pdf" || extension === "pdf") {
    const digitalPages = await extractPageTextsFromPdf({ bytes: input.bytes });

    if (hasUsefulPdfText(digitalPages)) {
      return digitalPages.filter((page) => page.text);
    }

    const scannedPages = await extractTextFromScannedPdf({
      bytes: input.bytes,
      pages: digitalPages.length || (await getPdfPageCount(input.bytes)),
    });

    return (
      hasUsefulPdfText(scannedPages) ? scannedPages : digitalPages
    ).filter((page) => page.text);
  }

  if (officeExtensions.has(extension)) {
    const text = await extractTextFromOfficeUpload({
      bytes: input.bytes,
      fileName,
    });

    return text ? [{ page: 1, text }] : [];
  }

  if (
    input.mimeType.startsWith("image/") &&
    process.env.DOCUSAI_ENABLE_OCR !== "false"
  ) {
    const text = await recognizeImageBytes(
      Buffer.from(input.bytes),
      input.mimeType,
    );

    return text ? [{ page: 1, text }] : [];
  }

  return [];
}

export async function createPdfFromImage(input: {
  bytes: ArrayBuffer;
  mimeType: string;
}) {
  const pdf = await PDFDocument.create();
  const bytes = new Uint8Array(input.bytes);
  const image = input.mimeType.includes("png")
    ? await pdf.embedPng(bytes)
    : input.mimeType.includes("jpeg") || input.mimeType.includes("jpg")
      ? await pdf.embedJpg(bytes)
      : null;

  if (!image) {
    return null;
  }

  const page = pdf.addPage([image.width, image.height]);

  page.drawImage(image, {
    x: 0,
    y: 0,
    width: image.width,
    height: image.height,
  });

  return pdf.save();
}

export async function processUploadedDocument(
  file: File,
  options: {
    extractedText?: string;
    pageTexts?: PageText[];
    pages?: number;
    skipServerOcr?: boolean;
    userContext?: string | null;
    appLanguage?: string | null;
  } = {},
) {
  const originalBytes = await file.arrayBuffer();
  const isImage = file.type.startsWith("image/");
  const pages =
    options.pages ||
    (file.type === "application/pdf"
      ? await getPdfPageCount(originalBytes)
      : 1);
  const submittedText = (options.extractedText || "").trim();
  const localPageTexts = options.skipServerOcr
    ? []
    : await extractPageTextsFromUpload({
        bytes: originalBytes,
        fileName: file.name,
        mimeType: file.type,
      });
  const localText =
    submittedText ||
    localPageTexts
      .map((page) => page.text)
      .join("\n\n")
      .trim();
  const aiMetadata = await generateDocumentMetadata({
    fileName: file.name,
    mimeType: file.type,
    bytes: originalBytes,
    fallbackTitle: titleFromFileName(file.name) || file.name,
    appLanguage: options.appLanguage,
    extractedText: localText,
    userContext: options.userContext,
    pages,
  });
  const submittedPageTexts = (options.pageTexts || []).filter((page) =>
    page.text.trim(),
  );
  const pageTexts: PageText[] = submittedPageTexts.length
    ? submittedPageTexts
    : localPageTexts.length
      ? localPageTexts
      : aiMetadata.pageTexts.length
        ? aiMetadata.pageTexts
        : localText
          ? [{ page: 1, text: localText }]
          : [];
  const extractedText =
    localText ||
    aiMetadata.extractedText ||
    pageTexts
      .map((page) => page.text)
      .join("\n\n")
      .trim();
  const processedPdf = isImage
    ? await createPdfFromImage({
        bytes: originalBytes,
        mimeType: file.type,
      })
    : null;

  return {
    ...aiMetadata,
    extractedText,
    processedPdf,
    originalBytes,
    pages,
    pageTexts,
  };
}
