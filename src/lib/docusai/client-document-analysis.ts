"use client";

import {
  type CropPoint,
  cropImageFileWithOpenCV,
  detectDocumentCropPoints,
  enhanceImageFileWithOpenCV,
} from "./client-opencv";

type PageText = { page: number; text: string };

export type { CropPoint };

export type ImageProcessingOptions = {
  crop: boolean;
  binarize: boolean;
  contrast: number;
  rotation: 0 | 90 | 180 | 270;
  invert: boolean;
};

export type ClientDocumentAnalysis = {
  file: File;
  pages: number;
  pageTexts: PageText[];
  extractedText: string;
  wasEnhanced: boolean;
  warning?: string;
};

const OCR_TIMEOUT_MS = 90_000;
const OPENCV_TIMEOUT_MS = 8_000;

const imageExtensions = new Set([
  "jpg",
  "jpeg",
  "png",
  "heic",
  "heif",
  "webp",
  "tiff",
  "tif",
  "bmp",
]);

const plainTextExtensions = new Set(["txt", "md", "csv", "rtf"]);
const officeExtensions = new Set(["docx", "xlsx", "pptx"]);

function getFileExtension(file: File) {
  return file.name.split(".").pop()?.toLowerCase() || "";
}

function isImageFile(file: File) {
  return (
    file.type.startsWith("image/") ||
    imageExtensions.has(getFileExtension(file))
  );
}

function isPdfFile(file: File) {
  return file.type === "application/pdf" || getFileExtension(file) === "pdf";
}

function isPlainTextFile(file: File) {
  return (
    file.type.startsWith("text/") ||
    plainTextExtensions.has(getFileExtension(file))
  );
}

function isOfficeFile(file: File) {
  return officeExtensions.has(getFileExtension(file));
}

const withClientTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
) => {
  let timeoutId: number | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(
      () => reject(new Error(`${label} tardó demasiado y fue omitido.`)),
      timeoutMs,
    );
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timeoutId) {
      window.clearTimeout(timeoutId);
    }
  }
};

const normalizeText = (text: string) => text.replace(/\s+/g, " ").trim();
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

  const parsed = new DOMParser().parseFromString(xml, "application/xml");
  const nodes = parsed.getElementsByTagName("t");
  const textNodes = nodes.length
    ? Array.from(nodes)
    : Array.from(parsed.getElementsByTagName("a:t"));

  return normalizeText(
    textNodes
      .map((node) => node.textContent || "")
      .filter(Boolean)
      .join(" "),
  );
}

async function loadZip(file: File) {
  const { default: JSZip } = await import("jszip");
  return JSZip.loadAsync(await file.arrayBuffer());
}

async function extractTextFromPlainFile(file: File): Promise<PageText[]> {
  const rawText = await file.text();
  const text =
    getFileExtension(file) === "rtf"
      ? stripRtf(rawText)
      : normalizeText(rawText);

  return text ? [{ page: 1, text }] : [];
}

async function extractTextFromDocx(file: File): Promise<PageText[]> {
  const zip = await loadZip(file);
  const documentXml = await zip.file("word/document.xml")?.async("text");
  const text = documentXml ? extractXmlText(documentXml) : "";

  return text ? [{ page: 1, text }] : [];
}

async function extractTextFromXlsx(file: File): Promise<PageText[]> {
  const zip = await loadZip(file);
  const sharedStringsXml = await zip
    .file("xl/sharedStrings.xml")
    ?.async("text");
  const sharedStrings = sharedStringsXml
    ? Array.from(
        new DOMParser()
          .parseFromString(sharedStringsXml, "application/xml")
          .getElementsByTagName("si"),
      ).map((item) => extractXmlText(item.outerHTML))
    : [];
  const sheetFiles = Object.keys(zip.files)
    .filter((path) => /^xl\/worksheets\/sheet\d+\.xml$/.test(path))
    .sort((left, right) =>
      left.localeCompare(right, undefined, { numeric: true }),
    );
  const pages = await Promise.all(
    sheetFiles.map(async (path, index) => {
      const xml = await zip.file(path)?.async("text");

      if (!xml) {
        return { page: index + 1, text: "" };
      }

      const parsed = new DOMParser().parseFromString(xml, "application/xml");
      const cells = Array.from(parsed.getElementsByTagName("c"));
      const text = normalizeText(
        cells
          .map((cell) => {
            const value = cell.getElementsByTagName("v")[0]?.textContent || "";

            if (cell.getAttribute("t") === "s") {
              return sharedStrings[Number(value)] || "";
            }

            return value;
          })
          .filter(Boolean)
          .join(" "),
      );

      return { page: index + 1, text };
    }),
  );

  return pages.filter((page) => page.text);
}

async function extractTextFromPptx(file: File): Promise<PageText[]> {
  const zip = await loadZip(file);
  const slideFiles = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort((left, right) =>
      left.localeCompare(right, undefined, { numeric: true }),
    );
  const pages = await Promise.all(
    slideFiles.map(async (path, index) => {
      const xml = await zip.file(path)?.async("text");
      return { page: index + 1, text: xml ? extractXmlText(xml) : "" };
    }),
  );

  return pages.filter((page) => page.text);
}

async function extractTextFromOfficeFile(file: File): Promise<PageText[]> {
  const extension = getFileExtension(file);

  if (extension === "docx") {
    return extractTextFromDocx(file);
  }

  if (extension === "xlsx") {
    return extractTextFromXlsx(file);
  }

  if (extension === "pptx") {
    return extractTextFromPptx(file);
  }

  return [];
}

async function loadPdfDocument(file: File) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.mjs",
    import.meta.url,
  ).toString();

  const bytes = await file.arrayBuffer();
  return pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
}

export async function getPdfPageCountInBrowser(file: File) {
  if (!isPdfFile(file)) {
    return 1;
  }

  try {
    const pdf = await loadPdfDocument(file);
    const pages = pdf.numPages || 1;
    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
    return pages;
  } catch {
    return 1;
  }
}

export async function renderPdfFirstPageToCanvasInBrowser(
  file: File,
  scale = 1.6,
) {
  const pdf = await loadPdfDocument(file);

  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Canvas 2D no disponible para renderizar PDF.");
    }

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await page.render({ canvas, canvasContext: context, viewport }).promise;
    page.cleanup();

    return canvas;
  } finally {
    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
  }
}

async function extractTextFromPdf(file: File) {
  const pdf = await loadPdfDocument(file);
  const pageTexts: PageText[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = normalizeText(
        content.items
          .map((item) => ("str" in item ? String(item.str) : ""))
          .join(" "),
      );

      pageTexts.push({ page: pageNumber, text });
      page.cleanup();
    }
  } finally {
    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
  }

  return pageTexts;
}

async function createTesseractWorker() {
  const { createWorker } = await import("tesseract.js");
  return createWorker("spa+eng");
}

async function recognizeCanvas(
  worker: Awaited<ReturnType<typeof createTesseractWorker>>,
  canvas: HTMLCanvasElement,
) {
  const result = await withClientTimeout(
    worker.recognize(canvas),
    OCR_TIMEOUT_MS,
    "OCR con Tesseract",
  );

  return normalizeText(result.data.text || "");
}

async function extractTextFromImage(file: File): Promise<PageText[]> {
  const worker = await createTesseractWorker();

  try {
    const result = await withClientTimeout(
      worker.recognize(file),
      OCR_TIMEOUT_MS,
      "OCR con Tesseract",
    );

    return [{ page: 1, text: normalizeText(result.data.text || "") }];
  } finally {
    await worker.terminate();
  }
}

async function extractTextFromScannedPdf(file: File): Promise<PageText[]> {
  const pdf = await loadPdfDocument(file);
  const worker = await createTesseractWorker();
  const pageTexts: PageText[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      if (!context) {
        pageTexts.push({ page: pageNumber, text: "" });
        continue;
      }

      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      await page.render({ canvas, canvasContext: context, viewport }).promise;
      pageTexts.push({
        page: pageNumber,
        text: await recognizeCanvas(worker, canvas),
      });
      page.cleanup();
    }
  } finally {
    await worker.terminate();
    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
  }

  return pageTexts;
}

export async function suggestCropPointsInBrowser(file: File) {
  return withClientTimeout(
    detectDocumentCropPoints(file),
    OPENCV_TIMEOUT_MS,
    "Detección de bordes",
  );
}

export async function cropImageInBrowser(input: {
  file: File;
  points: CropPoint[];
  imageOptions: ImageProcessingOptions;
}) {
  return withClientTimeout(
    cropImageFileWithOpenCV({
      file: input.file,
      points: input.points,
      options: input.imageOptions,
    }),
    OPENCV_TIMEOUT_MS,
    "Recorte de imagen",
  );
}

export async function prepareImageInBrowser(
  file: File,
  imageOptions: ImageProcessingOptions,
) {
  return withClientTimeout(
    enhanceImageFileWithOpenCV(file, imageOptions),
    OPENCV_TIMEOUT_MS,
    "Mejora con OpenCV",
  );
}

export async function extractTextFromPreparedImage(file: File) {
  return extractTextFromImage(file);
}

function drawWrappedCanvasText(input: {
  context: CanvasRenderingContext2D;
  maxLines: number;
  text: string;
  x: number;
  y: number;
  lineHeight: number;
  maxWidth: number;
}) {
  const words = input.text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const nextLine = line ? `${line} ${word}` : word;

    if (input.context.measureText(nextLine).width > input.maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = nextLine;
    }

    if (lines.length === input.maxLines) {
      break;
    }
  }

  if (line && lines.length < input.maxLines) {
    lines.push(line);
  }

  lines.forEach((item, index) => {
    input.context.fillText(item, input.x, input.y + index * input.lineHeight);
  });
}

async function canvasToJpegFile(canvas: HTMLCanvasElement, fileName: string) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => {
        if (value) {
          resolve(value);
          return;
        }

        reject(new Error("No pude generar la preview del documento."));
      },
      "image/jpeg",
      0.88,
    );
  });

  return new File([blob], fileName, { type: "image/jpeg" });
}

const COVER_WIDTH = 1080;
const COVER_HEIGHT = 1528;
const COVER_MARGIN = 72;

function createPageCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = COVER_WIDTH;
  canvas.height = COVER_HEIGHT;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas 2D no disponible para crear preview.");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);

  return { canvas, context };
}

function drawCoverFit(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
) {
  const scale = Math.max(
    targetWidth / sourceWidth,
    targetHeight / sourceHeight,
  );
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  const x = (targetWidth - width) / 2;
  const y = (targetHeight - height) / 2;

  context.drawImage(source, x, y, width, height);
}

async function createPdfThumbnail(file: File, fileName: string) {
  const pdf = await loadPdfDocument(file);

  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1.6 });
    const pageCanvas = document.createElement("canvas");
    const pageContext = pageCanvas.getContext("2d");

    if (!pageContext) {
      throw new Error("Canvas 2D no disponible para renderizar PDF.");
    }

    pageCanvas.width = Math.ceil(viewport.width);
    pageCanvas.height = Math.ceil(viewport.height);
    await page.render({
      canvas: pageCanvas,
      canvasContext: pageContext,
      viewport,
    }).promise;

    page.cleanup();

    return canvasToJpegFile(pageCanvas, fileName);
  } finally {
    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
  }
}

async function createImageThumbnail(file: File, fileName: string) {
  const image = await createImageBitmap(file);

  try {
    const { canvas, context } = createPageCanvas();
    drawCoverFit(
      context,
      image,
      image.width,
      image.height,
      canvas.width,
      canvas.height,
    );

    return await canvasToJpegFile(canvas, fileName);
  } finally {
    image.close();
  }
}

async function createTextThumbnail(input: {
  file: File;
  fileName: string;
  title: string;
  text: string;
}) {
  const { canvas, context } = createPageCanvas();
  const extension = getFileExtension(input.file).toUpperCase() || "DOC";

  context.fillStyle = "#0f172a";
  context.font =
    "700 38px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  drawWrappedCanvasText({
    context,
    maxLines: 3,
    text: input.title || input.file.name,
    x: COVER_MARGIN,
    y: 120,
    lineHeight: 54,
    maxWidth: COVER_WIDTH - COVER_MARGIN * 2,
  });

  context.fillStyle = "#64748b";
  context.font =
    "600 22px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  context.fillText(extension, COVER_MARGIN, 312);

  context.fillStyle = "#cbd5e1";
  context.fillRect(COVER_MARGIN, 358, COVER_WIDTH - COVER_MARGIN * 2, 2);

  context.fillStyle = "#334155";
  context.font =
    "400 22px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  drawWrappedCanvasText({
    context,
    maxLines: 10,
    text: input.text || "Documento sin texto extraído todavía.",
    x: COVER_MARGIN,
    y: 418,
    lineHeight: 40,
    maxWidth: COVER_WIDTH - COVER_MARGIN * 2,
  });

  return canvasToJpegFile(canvas, input.fileName);
}

export async function createDocumentThumbnailInBrowser(input: {
  file: File;
  title: string;
  extractedText: string;
}) {
  const safeName = input.file.name.replace(/\.[^.]+$/, "") || "documento";
  const fileName = `${safeName}-preview.jpg`;

  try {
    if (isPdfFile(input.file)) {
      return await createPdfThumbnail(input.file, fileName);
    }

    if (isImageFile(input.file)) {
      return await createImageThumbnail(input.file, fileName);
    }

    return await createTextThumbnail({
      file: input.file,
      fileName,
      title: input.title,
      text: input.extractedText,
    });
  } catch {
    return createTextThumbnail({
      file: input.file,
      fileName,
      title: input.title,
      text: input.extractedText,
    });
  }
}

export async function analyzeDocumentInBrowser(
  file: File,
  imageOptions: ImageProcessingOptions = {
    crop: true,
    binarize: false,
    contrast: 1,
    rotation: 0,
    invert: false,
  },
): Promise<ClientDocumentAnalysis> {
  let workingFile = file;
  let wasEnhanced = false;
  let warning: string | undefined;

  if (isImageFile(file)) {
    try {
      workingFile = await prepareImageInBrowser(file, imageOptions);
      wasEnhanced = true;
    } catch (error) {
      warning =
        error instanceof Error
          ? error.message
          : "No pude mejorar la imagen con OpenCV.";
      workingFile = file;
    }
  }

  let pageTexts: PageText[] = [];
  let pages = 1;

  if (isPdfFile(workingFile)) {
    const pdfTextPages = await extractTextFromPdf(workingFile);
    pages = pdfTextPages.length || 1;
    const hasRealText = pdfTextPages.some((page) => page.text.length > 20);
    pageTexts = hasRealText
      ? pdfTextPages
      : await extractTextFromScannedPdf(workingFile);
  } else if (isImageFile(workingFile)) {
    pageTexts = await extractTextFromImage(workingFile);
  } else if (isPlainTextFile(workingFile)) {
    pageTexts = await extractTextFromPlainFile(workingFile);
  } else if (isOfficeFile(workingFile)) {
    pageTexts = await extractTextFromOfficeFile(workingFile);
  }

  pages = pageTexts.length || pages;

  const extractedText = pageTexts
    .map((page) => page.text)
    .filter(Boolean)
    .join("\n\n")
    .trim();

  return {
    file: workingFile,
    pages,
    pageTexts,
    extractedText,
    wasEnhanced,
    warning,
  };
}
