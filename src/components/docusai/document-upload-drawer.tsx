"use client";

import { useQueryClient } from "@tanstack/react-query";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconRotateClockwise,
  IconUpload,
  IconX,
} from "@/components/icons/reicon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from "@/components/ui/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Locale } from "@/i18n-config";
import {
  type CropPoint,
  cropImageInBrowser,
  getPdfPageCountInBrowser,
  type ImageProcessingOptions,
  prepareImageInBrowser,
  renderPdfFirstPageToCanvasInBrowser,
  suggestCropPointsInBrowser,
} from "@/lib/docusai/client-document-analysis";
import {
  type DocumentsWorkspaceCache,
  upsertDocumentIntoWorkspaceCache,
} from "@/lib/docusai/document-workspace-cache";
import type {
  DocusDocumentRecord,
  DocusSidebarRecentDocument,
} from "@/lib/docusai/schemas";
import { withLocalePathname } from "@/lib/locale-path";
import { cn } from "@/lib/utils";
import { orgHeaders } from "./chat-queries";
import { DocumentFileCover } from "./document-file-cover";
import { DocumentPreview } from "./document-preview";

type CropHandle = { type: "corner"; index: number };

type UploadImagePageDraft = {
  id: string;
  file: File;
  sourceFile: File;
  originalName: string;
  previewUrl: string;
  imageOptions: ImageProcessingOptions;
  cropPoints: CropPoint[];
};

type MultiUploadDraft = {
  id: string;
  file: File;
  originalName: string;
  pages: number;
};

type PreparingImagePage = {
  id: string;
  name: string;
  status: "processing" | "ready" | "error";
  previewUrl?: string;
  error?: string;
};

type SidebarCache = {
  favoriteDocuments?: unknown[];
  recentChats?: unknown[];
  recentDocuments?: DocusSidebarRecentDocument[];
};

type ChatBootstrapCache = {
  documents: DocusDocumentRecord[];
  messages?: unknown[];
  sessions?: unknown[];
};

function upsertDocument(
  documents: DocusDocumentRecord[],
  document: DocusDocumentRecord,
) {
  const withoutCurrent = documents.filter((item) => item.id !== document.id);

  return [document, ...withoutCurrent];
}

type UploadDraft = {
  file: File;
  sourceFile: File;
  originalName: string;
  previewUrl: string;
  title: string;
  description: string;
  category: string;
  tags: string;
  aiSummary: string;
  aiContext: string;
  extractedText: string;
  pageTexts: Array<{ page: number; text: string }>;
  pages: number;
  isAnalyzing: boolean;
  imageOptions: ImageProcessingOptions;
  cropPoints: CropPoint[];
  imagePages: UploadImagePageDraft[];
  activeImagePageId: string | null;
  scanStage: "crop" | "preview";
  processedScanFile: File | null;
  processedScanPreviewUrl: string | null;
  processedScanPreviewUrls: string[];
  processedScanPreviewIndex: number;
};

const defaultImageOptions: ImageProcessingOptions = {
  crop: false,
  binarize: false,
  contrast: 1,
  rotation: 0,
  invert: false,
};

const defaultCropPoints: CropPoint[] = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
];

const cropPointKeys = ["top-left", "top-right", "bottom-right", "bottom-left"];

const fileAccept =
  ".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.rtf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown,text/csv,application/rtf";
const multiUploadPersistBatchSize = 1;
const imageAccept =
  ".jpg,.jpeg,.png,.heic,.heif,.webp,.tiff,.tif,.bmp,image/jpeg,image/png,image/heic,image/heif,image/webp,image/tiff,image/bmp";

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
const heicExtensions = new Set(["heic", "heif"]);

const extractableDocumentExtensions = new Set([
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "txt",
  "md",
  "csv",
  "rtf",
]);

function getFileExtension(file: File) {
  return file.name.split(".").pop()?.toLowerCase() || "";
}

function chunkArray<T>(items: T[], size: number) {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
}

function isImageFile(file: File) {
  return (
    file.type.startsWith("image/") ||
    imageExtensions.has(getFileExtension(file))
  );
}
function isHeicFile(file: File) {
  return (
    heicExtensions.has(getFileExtension(file)) ||
    file.type === "image/heic" ||
    file.type === "image/heif"
  );
}

function readableError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return "Error desconocido.";
}

async function normalizeBrowserImageFile(file: File) {
  if (!isHeicFile(file)) {
    return file;
  }

  try {
    const { heicTo, isHeic } = await import("heic-to");
    const isRealHeic = await isHeic(file);

    if (!isRealHeic) {
      throw new Error(
        "El archivo tiene extensión HEIC/HEIF, pero su contenido no parece ser una imagen HEIC válida.",
      );
    }

    const blob = await heicTo({
      blob: file,
      quality: 0.92,
      type: "image/jpeg",
    });
    const fileName = file.name.replace(/\.(heic|heif)$/i, ".jpg");

    return new File([blob], fileName || "foto-iphone.jpg", {
      lastModified: file.lastModified,
      type: "image/jpeg",
    });
  } catch (error) {
    throw new Error(
      `No pude convertir la foto HEIC a JPEG. ${readableError(
        error,
      )} Si puedes, cambia la cámara del iPhone a "Más compatible" o comparte la foto como JPG y vuelve a intentar.`,
    );
  }
}

function isPdfFile(file: File) {
  return file.type === "application/pdf" || getFileExtension(file) === "pdf";
}

function fileTypeFromFile(file: File): DocusDocumentRecord["fileType"] {
  const extension = getFileExtension(file);

  if (isPdfFile(file)) return "pdf";
  if (isImageFile(file)) return "image";
  if (extension === "docx") return "word";
  if (extension === "xlsx") return "excel";
  if (extension === "pptx") return "powerpoint";
  if (extension === "txt") return "text";
  if (extension === "md") return "markdown";
  if (extension === "csv") return "csv";
  if (extension === "rtf") return "rtf";

  return "pdf";
}

function draftRecordFromFile(input: {
  aiSummary?: string;
  description?: string;
  file: File;
  id?: string;
  originalName: string;
  pages: number;
  title?: string;
}): DocusDocumentRecord {
  const now = new Date().toISOString();

  return {
    id: input.id || "draft",
    organizationId: "draft",
    folderId: null,
    uploadedBy: "local",
    title: input.title || input.originalName,
    description: input.description || "",
    category: "General",
    tags: [],
    status: "ready",
    visibility: "organization",
    fileType: fileTypeFromFile(input.file),
    originalFileName: input.file.name,
    originalFilePath: "",
    processedFilePath: null,
    thumbnailPath: null,
    mimeType: input.file.type || null,
    fileExtension: input.file.name.split(".").pop()?.toLowerCase() || null,
    fileSizeBytes: input.file.size,
    extractedText: "",
    aiSummary: input.aiSummary || "",
    aiContext: null,
    detectedDate: null,
    allowDownload: true,
    isFavorite: false,
    createdAt: now,
    updatedAt: now,
    pages: input.pages,
    processingError: null,
  };
}

function classifyDetectedCode(rawValue: string) {
  if (/^https?:\/\//i.test(rawValue)) return "url";
  if (
    /^mailto:/i.test(rawValue) ||
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawValue)
  ) {
    return "email";
  }
  if (/^tel:/i.test(rawValue)) return "phone";
  if (/BEGIN:VCARD/i.test(rawValue)) return "vcard";
  if (/upi:|paypal|stripe|payment|pago/i.test(rawValue)) return "payment";

  return "unknown";
}

function normalizeZxingFormat(format: BarcodeFormat) {
  return (BarcodeFormat[format] || "unknown").toLowerCase();
}

async function createCanvasForCodeDetection(file: File) {
  if (isPdfFile(file)) {
    return renderPdfFirstPageToCanvasInBrowser(file);
  }

  if (!file.type.startsWith("image/")) {
    return null;
  }

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  if (!context) {
    bitmap.close();
    return null;
  }

  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();

  return canvas;
}

async function detectCodesInBrowser(file: File) {
  try {
    const canvas = await createCanvasForCodeDetection(file);

    if (!canvas) {
      return [];
    }

    const hints = new Map<DecodeHintType, BarcodeFormat[]>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
      BarcodeFormat.PDF_417,
      BarcodeFormat.AZTEC,
      BarcodeFormat.CODE_128,
      BarcodeFormat.EAN_13,
    ]);

    const reader = new BrowserMultiFormatReader(hints);
    const result = reader.decodeFromCanvas(canvas);
    const rawValue = result.getText();
    const points = result.getResultPoints();
    const xPoints = points.map((point) => point.getX());
    const yPoints = points.map((point) => point.getY());

    return [
      {
        boundingBox:
          xPoints.length > 0 && yPoints.length > 0
            ? {
                height: Math.max(...yPoints) - Math.min(...yPoints),
                width: Math.max(...xPoints) - Math.min(...xPoints),
                x: Math.min(...xPoints),
                y: Math.min(...yPoints),
              }
            : null,
        format: normalizeZxingFormat(result.getBarcodeFormat()),
        kind: classifyDetectedCode(rawValue),
        pageNumber: 1,
        rawValue,
      },
    ].filter((code) => code.rawValue.trim());
  } catch {
    return [];
  }
}

function draftCoverDocument(draft: UploadDraft): DocusDocumentRecord {
  return draftRecordFromFile({
    aiSummary: draft.aiSummary,
    description: draft.description,
    file: draft.file,
    originalName: draft.originalName,
    pages: draft.pages,
    title: draft.title,
  });
}

function documentExtension(document: DocusDocumentRecord) {
  const extensions: Record<DocusDocumentRecord["fileType"], string> = {
    pdf: "PDF",
    word: "DOCX",
    excel: "XLSX",
    powerpoint: "PPTX",
    text: "TXT",
    markdown: "MD",
    csv: "CSV",
    rtf: "RTF",
    image: "IMG",
  };

  return extensions[document.fileType];
}

function formatDraftFileSize(
  bytes: number | null | undefined,
  locale: string,
  t: (key: string) => string,
) {
  if (!bytes) {
    return t("Sin dato");
  }

  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${new Intl.NumberFormat(locale, {
    maximumFractionDigits: unitIndex === 0 ? 0 : 1,
  }).format(size)} ${units[unitIndex]}`;
}

function MultiUploadDraftItem({
  draft,
  locale,
  onRemove,
  t,
}: {
  draft: MultiUploadDraft;
  locale: string;
  onRemove: () => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  const document = draftRecordFromFile({
    file: draft.file,
    id: draft.id,
    originalName: draft.originalName,
    pages: draft.pages,
  });
  const metadata = [
    formatDraftFileSize(draft.file.size, locale, t),
    `${draft.pages} ${draft.pages === 1 ? t("página") : t("páginas")}`,
  ];

  return (
    <Item className="min-w-0 gap-2 px-2 py-2" size="sm" variant="outline">
      <ItemMedia
        className={
          document.fileType === "image"
            ? "h-14 w-10 overflow-hidden rounded-md bg-muted/30"
            : "h-14 w-10 overflow-visible"
        }
        variant="default"
      >
        <DocumentPreview
          className={
            document.fileType === "image" ? "object-contain" : undefined
          }
          document={document}
          size="compact"
        />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="max-w-full truncate">
          {draft.originalName}
        </ItemTitle>
        <ItemDescription className="line-clamp-1">
          {t("Listo para publicar cuando confirmes el lote.")}
        </ItemDescription>
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-muted-foreground text-[0.7rem]">
          {metadata.map((item) => (
            <span className="truncate" key={item}>
              {item}
            </span>
          ))}
        </div>
      </ItemContent>
      <ItemActions className="gap-1 self-start">
        <Badge variant="outline">{documentExtension(document)}</Badge>
        <Button
          aria-label={t("Remover archivo", { name: draft.originalName })}
          onClick={onRemove}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <IconX />
        </Button>
      </ItemActions>
    </Item>
  );
}

function revokeUploadDraftUrls(draft: UploadDraft) {
  const urls = new Set([
    draft.previewUrl,
    draft.processedScanPreviewUrl,
    ...draft.processedScanPreviewUrls,
    ...draft.imagePages.map((page) => page.previewUrl),
  ]);

  for (const url of urls) {
    if (url) {
      URL.revokeObjectURL(url);
    }
  }
}

function syncActiveImagePage(draft: UploadDraft) {
  if (
    !isImageFile(draft.sourceFile) ||
    !draft.activeImagePageId ||
    draft.scanStage === "preview"
  ) {
    return draft;
  }

  return {
    ...draft,
    imagePages: draft.imagePages.map((page) =>
      page.id === draft.activeImagePageId
        ? {
            ...page,
            file: draft.file,
            sourceFile: draft.sourceFile,
            originalName: draft.originalName,
            previewUrl: draft.previewUrl,
            imageOptions: draft.imageOptions,
            cropPoints: draft.cropPoints,
          }
        : page,
    ),
  };
}

async function createPdfFromImagePages(input: {
  files: File[];
  fileName: string;
}) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();

  for (const file of input.files) {
    const imageBitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = imageBitmap.width;
    canvas.height = imageBitmap.height;

    const context = canvas.getContext("2d");

    if (!context) {
      imageBitmap.close();
      continue;
    }

    context.drawImage(imageBitmap, 0, 0);
    imageBitmap.close();

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }

          reject(new Error("No pude preparar una página del PDF."));
        },
        "image/jpeg",
        0.92,
      );
    });
    const image = await pdf.embedJpg(await jpegBlob.arrayBuffer());
    const page = pdf.addPage([image.width, image.height]);

    page.drawImage(image, {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    });
  }

  const bytes = await pdf.save();
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

  return new File([arrayBuffer], input.fileName, { type: "application/pdf" });
}

function orderCropPoints(points: CropPoint[]) {
  const sums = points.map((point) => point.x + point.y);
  const diffs = points.map((point) => point.y - point.x);

  return [
    points[sums.indexOf(Math.min(...sums))],
    points[diffs.indexOf(Math.min(...diffs))],
    points[sums.indexOf(Math.max(...sums))],
    points[diffs.indexOf(Math.max(...diffs))],
  ];
}

function rotateCropPointClockwise(point: CropPoint): CropPoint {
  return { x: 1 - point.y, y: point.x };
}

function rotateCropPoints(
  points: CropPoint[],
  from: ImageProcessingOptions["rotation"],
  to: ImageProcessingOptions["rotation"],
) {
  const steps = (((to - from + 360) % 360) / 90) % 4;
  let rotatedPoints = points;

  for (let index = 0; index < steps; index += 1) {
    rotatedPoints = rotatedPoints.map(rotateCropPointClockwise);
  }

  return orderCropPoints(rotatedPoints);
}

export function DocumentUploadDrawer({ orgSlug }: { orgSlug: string }) {
  const cropMaskId = useId();
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const router = useRouter();
  const params = useParams<{ lang?: string }>();
  const currentLocale: Locale = params.lang === "en" ? "en" : "es";
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const addPageInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadDrawerOpen, setIsUploadDrawerOpen] = useState(false);
  const isMobile = useIsMobile();
  const [uploadDraft, setUploadDraft] = useState<UploadDraft | null>(null);
  const [multiUploadDrafts, setMultiUploadDrafts] = useState<
    MultiUploadDraft[]
  >([]);
  const [preparingImagePages, setPreparingImagePages] = useState<
    PreparingImagePage[]
  >([]);
  const [activeCropHandle, setActiveCropHandle] = useState<CropHandle | null>(
    null,
  );
  const [cropPreviewSize, setCropPreviewSize] = useState({
    width: 0,
    height: 0,
  });
  const [cropPointerPreviewPoint, setCropPointerPreviewPoint] =
    useState<CropPoint | null>(null);
  const cropDragOffsetRef = useRef<CropPoint>({ x: 0, y: 0 });
  const cropPreviewImageRef = useRef<HTMLImageElement>(null);
  const imageProcessingRunRef = useRef(0);
  const processingDocumentIdsRef = useRef(new Set<string>());

  useEffect(() => {
    const openPdfInput = () => pdfInputRef.current?.click();
    const openImageInput = () => imageInputRef.current?.click();
    const openScanInput = () => scanInputRef.current?.click();

    window.addEventListener("docusai:upload-pdf", openPdfInput);
    window.addEventListener("docusai:upload-image", openImageInput);
    window.addEventListener("docusai:scan", openScanInput);

    return () => {
      window.removeEventListener("docusai:upload-pdf", openPdfInput);
      window.removeEventListener("docusai:upload-image", openImageInput);
      window.removeEventListener("docusai:scan", openScanInput);
    };
  }, []);

  const measureCropPreview = useCallback(() => {
    const image = cropPreviewImageRef.current;

    if (!image) {
      return;
    }

    const rect = image.getBoundingClientRect();

    setCropPreviewSize({
      width: rect.width,
      height: rect.height,
    });
  }, []);

  const uploadDraftSourceFile = uploadDraft?.sourceFile;

  useEffect(() => {
    const image = cropPreviewImageRef.current;

    if (
      !image ||
      !uploadDraftSourceFile ||
      !isImageFile(uploadDraftSourceFile)
    ) {
      return;
    }

    measureCropPreview();

    const resizeObserver = new ResizeObserver(() => {
      measureCropPreview();
    });

    resizeObserver.observe(image);
    window.addEventListener("resize", measureCropPreview);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", measureCropPreview);
    };
  }, [measureCropPreview, uploadDraftSourceFile]);

  const createImagePageDraft = async (
    file: File,
  ): Promise<UploadImagePageDraft> => {
    const normalizedFile = await normalizeBrowserImageFile(file);
    const previewUrl = URL.createObjectURL(normalizedFile);

    return {
      id: crypto.randomUUID(),
      file: normalizedFile,
      sourceFile: normalizedFile,
      originalName: file.name,
      previewUrl,
      imageOptions: defaultImageOptions,
      cropPoints: defaultCropPoints,
    };
  };

  const updateSuggestedCropPoints = (
    pageId: string,
    points: CropPoint[] | null,
  ) => {
    if (!points) {
      return;
    }

    setUploadDraft((current) => {
      if (!current) {
        return current;
      }

      const nextDraft = {
        ...current,
        imagePages: current.imagePages.map((page) =>
          page.id === pageId ? { ...page, cropPoints: points } : page,
        ),
      };

      if (current.activeImagePageId !== pageId) {
        return nextDraft;
      }

      return {
        ...nextDraft,
        cropPoints: points,
      };
    });
  };

  const suggestImagePageCropPoints = (page: UploadImagePageDraft) => {
    suggestCropPointsInBrowser(page.file)
      .then((points) => updateSuggestedCropPoints(page.id, points))
      .catch(() => {
        // Keep the default editable rectangle when edge detection fails.
      });
  };

  const prepareUpload = async (file: File | undefined) => {
    if (!file) {
      return;
    }

    const extension = getFileExtension(file);
    const isSupportedFile =
      ["pdf", "docx", "xlsx", "pptx", "txt", "md", "csv", "rtf"].includes(
        extension || "",
      ) || isImageFile(file);

    if (!isSupportedFile) {
      toast.error(t("Formato no soportado todavía."));
      return;
    }

    setMultiUploadDrafts([]);
    setIsUploading(true);

    try {
      const imagePage = isImageFile(file)
        ? await createImagePageDraft(file)
        : null;
      const fileToPrepare = imagePage?.file || file;
      const originalName = file.name;
      const pages = await getPdfPageCountInBrowser(fileToPrepare);
      const previewUrl = imagePage?.previewUrl || "";

      setUploadDraft((current) => {
        if (current) {
          revokeUploadDraftUrls(current);
        }

        return {
          file: fileToPrepare,
          sourceFile: fileToPrepare,
          originalName,
          previewUrl,
          title: "",
          description: "",
          category: "",
          tags: "",
          aiSummary: "",
          aiContext: "",
          extractedText: "",
          pageTexts: [],
          pages,
          isAnalyzing: false,
          imageOptions: defaultImageOptions,
          cropPoints: defaultCropPoints,
          imagePages: imagePage ? [imagePage] : [],
          activeImagePageId: imagePage?.id ?? null,
          scanStage: "crop",
          processedScanFile: null,
          processedScanPreviewUrl: null,
          processedScanPreviewUrls: [],
          processedScanPreviewIndex: 0,
        };
      });
      setIsUploadDrawerOpen(true);

      if (imagePage) {
        suggestImagePageCropPoints(imagePage);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("No pude preparar el documento con detalle", {
              detail: readableError(error),
            }),
      );
    } finally {
      setIsUploading(false);
    }
  };

  const prepareImageUpload = async (files: File[]) => {
    const imageFiles = files.filter(isImageFile);

    if (!imageFiles.length) {
      toast.error(t("Selecciona una o más imágenes."));
      return;
    }

    if (imageFiles.length !== files.length) {
      toast.error(t("Para escanear varias páginas, selecciona solo imágenes."));
      return;
    }

    const preparationEntries: PreparingImagePage[] = imageFiles.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      status: "processing",
    }));

    setMultiUploadDrafts([]);
    setUploadDraft((current) => {
      if (current) {
        revokeUploadDraftUrls(current);
      }

      return null;
    });
    setPreparingImagePages(preparationEntries);
    setIsUploadDrawerOpen(true);
    setIsUploading(true);

    const imagePages: UploadImagePageDraft[] = [];
    let failed = 0;

    try {
      for (const [index, file] of imageFiles.entries()) {
        const preparationId = preparationEntries[index]?.id;

        try {
          const page = await createImagePageDraft(file);
          imagePages.push(page);

          setPreparingImagePages((current) =>
            current.map((item) =>
              item.id === preparationId
                ? {
                    ...item,
                    status: "ready",
                    previewUrl: page.previewUrl,
                  }
                : item,
            ),
          );
        } catch (error) {
          failed += 1;
          setPreparingImagePages((current) =>
            current.map((item) =>
              item.id === preparationId
                ? {
                    ...item,
                    status: "error",
                    error:
                      error instanceof Error
                        ? error.message
                        : "No pude preparar esta imagen.",
                  }
                : item,
            ),
          );
        }
      }

      const activePage = imagePages[0];

      if (!activePage) {
        toast.error(t("No pude preparar las imágenes seleccionadas."));
        return;
      }

      setUploadDraft({
        file: activePage.file,
        sourceFile: activePage.sourceFile,
        originalName: activePage.originalName,
        previewUrl: activePage.previewUrl,
        title: "",
        description: "",
        category: "",
        tags: "",
        aiSummary: "",
        aiContext: "",
        extractedText: "",
        pageTexts: [],
        pages: imagePages.length,
        isAnalyzing: false,
        imageOptions: activePage.imageOptions,
        cropPoints: activePage.cropPoints,
        imagePages,
        activeImagePageId: activePage.id,
        scanStage: "crop",
        processedScanFile: null,
        processedScanPreviewUrl: null,
        processedScanPreviewUrls: [],
        processedScanPreviewIndex: 0,
      });
      setPreparingImagePages([]);

      for (const page of imagePages) {
        suggestImagePageCropPoints(page);
      }

      if (failed) {
        toast.warning(
          t("imagenes preparadas con fallos", {
            count: imagePages.length,
            failed,
          }),
        );
      }
    } finally {
      setIsUploading(false);
    }
  };

  const addImagePagesToDraft = async (files: File[]) => {
    if (!files.length) {
      return;
    }

    if (!uploadDraft || !isImageFile(uploadDraft.sourceFile)) {
      await prepareImageUpload(files);
      return;
    }

    const imageFiles = files.filter(isImageFile);

    if (!imageFiles.length) {
      toast.error(t("Agrega una foto del documento."));
      return;
    }

    if (imageFiles.length !== files.length) {
      toast.error(t("Solo puedes agregar imágenes como páginas."));
      return;
    }

    setIsUploading(true);

    try {
      const pages = await Promise.all(imageFiles.map(createImagePageDraft));
      const firstPage = pages[0];

      setUploadDraft((current) =>
        current
          ? {
              ...current,
              file: firstPage.file,
              sourceFile: firstPage.sourceFile,
              originalName: firstPage.originalName,
              previewUrl: firstPage.previewUrl,
              imageOptions: firstPage.imageOptions,
              cropPoints: firstPage.cropPoints,
              imagePages: [...current.imagePages, ...pages],
              activeImagePageId: firstPage.id,
              pages: current.imagePages.length + pages.length,
              scanStage: "crop",
              processedScanFile: null,
              processedScanPreviewUrl: null,
              processedScanPreviewUrls: [],
              processedScanPreviewIndex: 0,
            }
          : current,
      );

      for (const page of pages) {
        suggestImagePageCropPoints(page);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("No pude agregar las páginas."),
      );
    } finally {
      setIsUploading(false);
    }
  };

  const updateUploadDraft = (patch: Partial<UploadDraft>) => {
    setUploadDraft((current) =>
      current ? syncActiveImagePage({ ...current, ...patch }) : current,
    );
  };

  const selectImagePage = (pageId: string) => {
    setUploadDraft((current) => {
      const page = current?.imagePages.find((item) => item.id === pageId);

      if (!current || !page) {
        return current;
      }

      return {
        ...syncActiveImagePage(current),
        file: page.file,
        sourceFile: page.sourceFile,
        originalName: page.originalName,
        previewUrl: page.previewUrl,
        imageOptions: page.imageOptions,
        cropPoints: page.cropPoints,
        activeImagePageId: page.id,
      };
    });
  };

  const clampCropPoint = (point: CropPoint) => ({
    x: Math.min(0.99, Math.max(0.01, point.x)),
    y: Math.min(0.99, Math.max(0.01, point.y)),
  });

  const updateCropPoint = (index: number, point: CropPoint) => {
    setUploadDraft((current) => {
      if (!current) {
        return current;
      }

      return syncActiveImagePage({
        ...current,
        cropPoints: current.cropPoints.map((item, itemIndex) =>
          itemIndex === index ? clampCropPoint(point) : item,
        ),
      });
    });
  };

  const cropPreviewWidth = Math.max(1, cropPreviewSize.width);
  const cropPreviewHeight = Math.max(1, cropPreviewSize.height);

  const toCropPreviewX = (point: CropPoint) => point.x * cropPreviewWidth;
  const toCropPreviewY = (point: CropPoint) => point.y * cropPreviewHeight;

  const handleCropPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!activeCropHandle) {
      return;
    }

    const rect =
      cropPreviewImageRef.current?.getBoundingClientRect() ??
      event.currentTarget.getBoundingClientRect();
    const pointerPoint = {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
    const point = clampCropPoint({
      x: pointerPoint.x - cropDragOffsetRef.current.x,
      y: pointerPoint.y - cropDragOffsetRef.current.y,
    });

    setCropPointerPreviewPoint(point);

    updateCropPoint(activeCropHandle.index, point);
  };

  const applyScanCropToDraft = async () => {
    const currentDraft = uploadDraft;

    if (!currentDraft || !isImageFile(currentDraft.sourceFile)) {
      return;
    }

    setIsUploading(true);
    setUploadDraft((current) =>
      current
        ? { ...syncActiveImagePage(current), isAnalyzing: true }
        : current,
    );

    try {
      const latestDraft = syncActiveImagePage(currentDraft);
      const processedPages = await Promise.all(
        latestDraft.imagePages.map((page) =>
          cropImageInBrowser({
            file: page.file,
            points: page.cropPoints,
            imageOptions: {
              binarize: false,
              contrast: 1,
              crop: false,
              invert: false,
              rotation: 0,
            },
          }).catch((error) => {
            toast.warning(
              error instanceof Error
                ? error.message
                : `No pude aplicar el recorte en ${page.originalName}.`,
            );

            return page.file;
          }),
        ),
      );
      const baseName = latestDraft.imagePages[0]?.originalName.replace(
        /\.[^.]+$/,
        "",
      );
      const processedFile =
        processedPages.length > 1
          ? await createPdfFromImagePages({
              files: processedPages,
              fileName: `${baseName || "documento-escaneado"}.pdf`,
            })
          : processedPages[0];

      if (!processedFile) {
        throw new Error("No pude preparar el preview final del escaneo.");
      }

      const previewUrls = processedPages.length
        ? processedPages.map((page) => URL.createObjectURL(page))
        : [URL.createObjectURL(processedFile)];
      const previewUrl = previewUrls[0];

      setUploadDraft((latest) => {
        if (!latest) {
          for (const url of previewUrls) {
            URL.revokeObjectURL(url);
          }
          return latest;
        }

        const previousPreviewUrls = new Set([
          latest.processedScanPreviewUrl,
          ...latest.processedScanPreviewUrls,
        ]);

        for (const url of previousPreviewUrls) {
          if (url) {
            URL.revokeObjectURL(url);
          }
        }

        return {
          ...latest,
          file: processedFile,
          previewUrl,
          pages: processedPages.length,
          isAnalyzing: false,
          scanStage: "preview",
          processedScanFile: processedFile,
          processedScanPreviewUrl: previewUrl,
          processedScanPreviewUrls: previewUrls,
          processedScanPreviewIndex: 0,
        };
      });
    } catch (error) {
      setUploadDraft((latest) =>
        latest ? { ...latest, isAnalyzing: false } : latest,
      );
      toast.error(
        error instanceof Error
          ? error.message
          : t("No pude aplicar el recorte del escaneo."),
      );
    } finally {
      setIsUploading(false);
    }
  };

  const returnToScanCrop = () => {
    setUploadDraft((current) => {
      if (!current || !isImageFile(current.sourceFile)) {
        return current;
      }

      const activePage =
        current.imagePages.find(
          (page) => page.id === current.activeImagePageId,
        ) || current.imagePages[0];

      if (!activePage) {
        return current;
      }

      const processedPreviewUrls = new Set([
        current.processedScanPreviewUrl,
        ...current.processedScanPreviewUrls,
      ]);

      for (const url of processedPreviewUrls) {
        if (url) {
          URL.revokeObjectURL(url);
        }
      }

      return {
        ...current,
        file: activePage.file,
        sourceFile: activePage.sourceFile,
        originalName: activePage.originalName,
        previewUrl: activePage.previewUrl,
        imageOptions: activePage.imageOptions,
        cropPoints: activePage.cropPoints,
        pages: current.imagePages.length,
        scanStage: "crop",
        processedScanFile: null,
        processedScanPreviewUrl: null,
        processedScanPreviewUrls: [],
        processedScanPreviewIndex: 0,
      };
    });
  };

  const navigateProcessedScanPreview = (direction: -1 | 1) => {
    setUploadDraft((current) => {
      if (
        !current ||
        current.scanStage !== "preview" ||
        current.processedScanPreviewUrls.length <= 1
      ) {
        return current;
      }

      const nextIndex = Math.min(
        current.processedScanPreviewUrls.length - 1,
        Math.max(0, current.processedScanPreviewIndex + direction),
      );
      const nextPreviewUrl = current.processedScanPreviewUrls[nextIndex];

      if (!nextPreviewUrl || nextIndex === current.processedScanPreviewIndex) {
        return current;
      }

      return {
        ...current,
        previewUrl: nextPreviewUrl,
        processedScanPreviewUrl: nextPreviewUrl,
        processedScanPreviewIndex: nextIndex,
      };
    });
  };

  const selectProcessedScanPreview = (index: number) => {
    setUploadDraft((current) => {
      if (
        !current ||
        current.scanStage !== "preview" ||
        index < 0 ||
        index >= current.processedScanPreviewUrls.length
      ) {
        return current;
      }

      const nextPreviewUrl = current.processedScanPreviewUrls[index];

      if (!nextPreviewUrl || index === current.processedScanPreviewIndex) {
        return current;
      }

      return {
        ...current,
        previewUrl: nextPreviewUrl,
        processedScanPreviewUrl: nextPreviewUrl,
        processedScanPreviewIndex: index,
      };
    });
  };

  const reprocessImageDraft = async (
    patch: Partial<ImageProcessingOptions>,
  ) => {
    const currentDraft = uploadDraft;

    if (!currentDraft || !isImageFile(currentDraft.sourceFile)) {
      return;
    }

    const runId = imageProcessingRunRef.current + 1;
    imageProcessingRunRef.current = runId;
    const nextOptions = { ...currentDraft.imageOptions, ...patch };
    const nextCropPoints =
      patch.rotation !== undefined &&
      patch.rotation !== currentDraft.imageOptions.rotation
        ? rotateCropPoints(
            currentDraft.cropPoints,
            currentDraft.imageOptions.rotation,
            nextOptions.rotation,
          )
        : currentDraft.cropPoints;

    updateUploadDraft({
      cropPoints: nextCropPoints,
      imageOptions: nextOptions,
      isAnalyzing: true,
    });

    try {
      const processedFile = await prepareImageInBrowser(
        currentDraft.sourceFile,
        nextOptions,
      );
      const nextPreviewUrl = URL.createObjectURL(processedFile);

      setUploadDraft((latest) => {
        if (!latest || imageProcessingRunRef.current !== runId) {
          URL.revokeObjectURL(nextPreviewUrl);
          return latest;
        }

        URL.revokeObjectURL(latest.previewUrl);

        return syncActiveImagePage({
          ...latest,
          file: processedFile,
          previewUrl: nextPreviewUrl,
          cropPoints: nextCropPoints,
          imageOptions: nextOptions,
        });
      });

      setUploadDraft((latest) => {
        if (!latest || imageProcessingRunRef.current !== runId) {
          return latest;
        }

        return { ...latest, isAnalyzing: false };
      });
    } catch (error) {
      setUploadDraft((latest) => {
        if (!latest || imageProcessingRunRef.current !== runId) {
          return latest;
        }

        return { ...latest, isAnalyzing: false };
      });
      toast.error(
        error instanceof Error
          ? error.message
          : t("No pude reprocesar la imagen."),
      );
    }
  };

  const resetUploadDrawer = () => {
    setUploadDraft((current) => {
      if (current) {
        revokeUploadDraftUrls(current);
      }

      return null;
    });
    setMultiUploadDrafts([]);
    setPreparingImagePages([]);
  };

  const closeUploadDrawer = () => {
    if (isUploading) {
      return;
    }

    resetUploadDrawer();
    setIsUploadDrawerOpen(false);
  };

  const documentHref = (document: DocusDocumentRecord) =>
    withLocalePathname(
      currentLocale,
      `/${orgSlug}/documents/${document.folderId || "root"}/${document.id}`,
    );

  const cachePersistedDocument = useCallback(
    (document: DocusDocumentRecord) => {
      queryClient.setQueryData<DocumentsWorkspaceCache>(
        ["docusai", "documents-workspace", orgSlug],
        (current) => upsertDocumentIntoWorkspaceCache(current, document),
      );
      queryClient.setQueryData<ChatBootstrapCache>(
        ["docusai", "chat-bootstrap", orgSlug],
        (current) =>
          current
            ? {
                ...current,
                documents: upsertDocument(current.documents, document),
              }
            : current,
      );
      queryClient.setQueryData<SidebarCache>(
        ["docusai", "sidebar", orgSlug],
        (current) =>
          current
            ? {
                ...current,
                recentDocuments: [
                  {
                    id: document.id,
                    folderId: document.folderId,
                    title: document.title,
                    category: document.category,
                    detectedDate: document.detectedDate,
                    fileType: document.fileType,
                    status: document.status,
                    processingStage: document.processingStage,
                  },
                  ...(current.recentDocuments || []).filter(
                    (item) => item.id !== document.id,
                  ),
                ].slice(0, 8),
              }
            : current,
      );
    },
    [orgSlug, queryClient],
  );

  const refreshDocumentSurfaces = useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ["docusai", "chat-bootstrap", orgSlug],
    });
    queryClient.invalidateQueries({
      queryKey: ["docusai", "documents-workspace", orgSlug],
    });
    queryClient.invalidateQueries({
      queryKey: ["docusai", "sidebar", orgSlug],
    });
    window.dispatchEvent(new Event("docusai:sidebar-refresh"));
  }, [orgSlug, queryClient]);

  const scheduleProcessingRefreshes = () => {
    refreshDocumentSurfaces();
    window.setTimeout(refreshDocumentSurfaces, 1000);
    window.setTimeout(refreshDocumentSurfaces, 4000);
  };

  const processPersistedDocument = useCallback(
    async (documentId: string) => {
      if (processingDocumentIdsRef.current.has(documentId)) {
        return null;
      }

      processingDocumentIdsRef.current.add(documentId);

      try {
        const response = await fetch(`/api/documents/${documentId}/process`, {
          method: "POST",
          headers: orgHeaders(orgSlug),
        });
        const data = (await response.json().catch(() => null)) as {
          document?: DocusDocumentRecord;
          error?: string;
        } | null;

        if (!response.ok || !data?.document) {
          throw new Error(
            data?.error || "No pude procesar el documento persistido.",
          );
        }

        cachePersistedDocument(data.document);
        refreshDocumentSurfaces();
        return data.document;
      } finally {
        processingDocumentIdsRef.current.delete(documentId);
      }
    },
    [cachePersistedDocument, orgSlug, refreshDocumentSurfaces],
  );

  useEffect(() => {
    let cancelled = false;

    const resumePendingDocuments = async () => {
      try {
        const response = await fetch("/api/documents", {
          headers: orgHeaders(orgSlug),
        });

        if (!response.ok) {
          return;
        }

        const data = (await response.json()) as {
          documents?: DocusDocumentRecord[];
        };
        const pendingDocuments = (data.documents || []).filter(
          (document) =>
            document.status === "uploading" || document.status === "processing",
        );

        for (const document of pendingDocuments) {
          if (cancelled) {
            return;
          }

          await processPersistedDocument(document.id).catch(() => {
            // The backend marks failed documents; keep resuming the rest.
          });
        }
      } finally {
        if (!cancelled) {
          refreshDocumentSurfaces();
        }
      }
    };

    resumePendingDocuments();
    window.addEventListener(
      "docusai:process-pending-documents",
      resumePendingDocuments,
    );

    return () => {
      cancelled = true;
      window.removeEventListener(
        "docusai:process-pending-documents",
        resumePendingDocuments,
      );
    };
  }, [orgSlug, processPersistedDocument, refreshDocumentSurfaces]);

  const persistPreparedFile = async (input: {
    aiContext?: string;
    category?: string;
    description?: string;
    file: File;
    originalName: string;
    pages: number;
    processingInstructions?: unknown;
    tags?: string;
    title?: string;
  }) => {
    const formData = new FormData();

    formData.append("file", input.file);
    formData.append("title", input.title || "");
    formData.append("description", input.description || "");
    formData.append("aiContext", input.aiContext || "");
    formData.append("category", input.category || "");
    formData.append(
      "tags",
      JSON.stringify(
        (input.tags || "")
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    );
    formData.append("extractedText", input.aiContext || "");
    formData.append(
      "pageTexts",
      JSON.stringify(
        input.aiContext ? [{ page: 1, text: input.aiContext }] : [],
      ),
    );
    formData.append("pages", String(input.pages));

    const detectedCodes = await detectCodesInBrowser(input.file);
    if (detectedCodes.length) {
      formData.append("detectedCodes", JSON.stringify(detectedCodes));
    }

    if (input.processingInstructions) {
      formData.append(
        "processingInstructions",
        JSON.stringify(input.processingInstructions),
      );
    }

    const uploadPromise = fetch("/api/documents", {
      method: "POST",
      headers: orgHeaders(orgSlug),
      body: formData,
    });

    scheduleProcessingRefreshes();

    const response = await uploadPromise;
    const data = (await response.json()) as {
      document?: DocusDocumentRecord;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || "Upload failed");
    }

    if (!data.document) {
      throw new Error("El backend no devolvió documento.");
    }

    cachePersistedDocument(data.document);
    refreshDocumentSurfaces();

    return data.document;
  };

  const publishPreparedFile = async (input: {
    aiContext?: string;
    category?: string;
    description?: string;
    file: File;
    originalName: string;
    pages: number;
    processingInstructions?: unknown;
    tags?: string;
    title?: string;
  }) => {
    const document = await persistPreparedFile(input);

    toast.loading(t("Procesando IA en segundo plano..."), {
      id: "document-background-processing",
    });
    void processPersistedDocument(document.id)
      .then((processedDocument) => {
        if (processedDocument?.status === "failed") {
          toast.error(
            processedDocument.processingError ||
              t("El documento falló al procesarse."),
          );
          return;
        }

        if (processedDocument) {
          toast.success(t("Procesamiento IA completado."), {
            id: "document-background-processing",
          });
        }
      })
      .catch((error) => {
        toast.error(
          error instanceof Error
            ? error.message
            : t("El procesamiento IA requiere reintento."),
          { id: "document-background-processing" },
        );
      });

    return document;
  };

  const prepareMultipleFiles = async (files: File[]) => {
    if (!files.length) {
      return;
    }

    if (files.length > 25) {
      toast.error(t("Puedes subir máximo 25 archivos por lote."));
      return;
    }

    if (files.some(isImageFile)) {
      toast.error(
        t("Las imágenes se suben una por una para mantener el recorte."),
      );
      return;
    }

    const unsupportedFile = files.find(
      (file) => !extractableDocumentExtensions.has(getFileExtension(file)),
    );

    if (unsupportedFile) {
      toast.error(
        t("Formato no soportado con archivo", { name: unsupportedFile.name }),
      );
      return;
    }

    setIsUploading(true);

    try {
      const drafts = await Promise.all(
        files.map(async (file) => ({
          id: crypto.randomUUID(),
          file,
          originalName: file.name,
          pages: await getPdfPageCountInBrowser(file),
        })),
      );

      setUploadDraft((current) => {
        if (current) {
          revokeUploadDraftUrls(current);
        }

        return null;
      });
      setMultiUploadDrafts(drafts);
      setIsUploadDrawerOpen(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("No pude preparar los documentos."),
      );
    } finally {
      setIsUploading(false);
    }
  };

  const removeMultiUploadDraft = (draftId: string) => {
    setMultiUploadDrafts((current) => {
      const nextDrafts = current.filter((draft) => draft.id !== draftId);

      if (!nextDrafts.length) {
        setIsUploadDrawerOpen(false);
      }

      return nextDrafts;
    });
  };

  const processDocumentsInBackground = useCallback(
    async (documents: DocusDocumentRecord[]) => {
      let processed = 0;
      let failed = 0;
      let firstError: string | null = null;

      for (const document of documents) {
        try {
          await processPersistedDocument(document.id);
          processed += 1;
        } catch (error) {
          failed += 1;
          firstError ||= error instanceof Error ? error.message : null;
        }

        if (processed + failed < documents.length) {
          toast.loading(
            t("Procesando IA documentos", {
              current: processed + failed,
              total: documents.length,
            }),
            { id: "document-background-processing" },
          );
        }
      }

      if (failed) {
        toast.warning(
          [
            t("documentos procesados con reintentos", { processed, failed }),
            firstError ? t("Primer error", { error: firstError }) : "",
          ]
            .filter(Boolean)
            .join(" "),
          { id: "document-background-processing" },
        );
      } else if (documents.length) {
        toast.success(t("Procesamiento IA completado."), {
          id: "document-background-processing",
        });
      }

      refreshDocumentSurfaces();
    },
    [processPersistedDocument, refreshDocumentSurfaces, t],
  );

  const publishMultipleFiles = async () => {
    const drafts = multiUploadDrafts;

    if (!drafts.length) {
      return;
    }

    setIsUploading(true);
    setIsUploadDrawerOpen(false);

    const toastId = toast.loading(
      t("Subiendo archivos en lotes", {
        count: drafts.length,
        batchSize: multiUploadPersistBatchSize,
      }),
    );
    let uploaded = 0;

    try {
      const persistedDocuments: DocusDocumentRecord[] = [];
      const batches = chunkArray(drafts, multiUploadPersistBatchSize);

      for (const batch of batches) {
        const batchDocuments = await Promise.all(
          batch.map((draft) =>
            persistPreparedFile({
              file: draft.file,
              originalName: draft.originalName,
              pages: draft.pages,
            }),
          ),
        );

        persistedDocuments.push(...batchDocuments);
        uploaded += batch.length;
        toast.loading(
          t("Subidos archivos", { uploaded, total: drafts.length }),
          {
            id: toastId,
          },
        );
      }

      setMultiUploadDrafts([]);
      toast.success(
        t("Documentos subidos. El procesamiento IA continúa en segundo plano."),
        { id: toastId },
      );
      void processDocumentsInBackground(persistedDocuments);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("No pude terminar la subida del lote de documentos."),
        { id: toastId },
      );
    } finally {
      refreshDocumentSurfaces();
      setIsUploading(false);
    }
  };

  const handleDocumentInputFiles = (fileList: FileList | null) => {
    const files = Array.from(fileList || []);

    if (files.length > 1) {
      prepareMultipleFiles(files);
      return;
    }

    prepareUpload(files[0]);
  };

  const buildImageProcessingInstructions = (draft: UploadDraft) => ({
    kind: "user-controlled-crop",
    version: 1,
    output: draft.imagePages.length > 1 ? "pdf" : "image",
    pages: draft.imagePages.map((page, index) => ({
      page: index + 1,
      originalName: page.originalName,
      cropPoints: page.cropPoints,
      imageOptions: page.imageOptions,
    })),
  });

  const publishUploadDraft = async () => {
    const draft = uploadDraft;

    if (!draft) {
      return;
    }

    let fileToPublish = draft.file;
    let pagesToPublish = draft.pages;
    let processingInstructions: unknown;

    if (isImageFile(draft.sourceFile)) {
      if (!draft.processedScanFile) {
        toast.error(
          t("Primero aplica el recorte para revisar el documento final."),
        );
        return;
      }

      fileToPublish = draft.processedScanFile;
      pagesToPublish = draft.imagePages.length;
      processingInstructions = buildImageProcessingInstructions(
        syncActiveImagePage(draft),
      );
    }

    setIsUploading(true);
    setIsUploadDrawerOpen(false);
    setUploadDraft(null);
    revokeUploadDraftUrls(draft);

    const toastId = toast.loading(
      t("Publicando documento en segundo plano..."),
    );

    try {
      const publishedDocument = await publishPreparedFile({
        aiContext: draft.aiContext,
        category: draft.category,
        description: draft.description,
        file: fileToPublish,
        originalName: draft.originalName,
        pages: pagesToPublish,
        processingInstructions,
        tags: draft.tags,
        title: draft.title,
      });

      if (publishedDocument.status === "failed") {
        toast.error(
          publishedDocument.processingError ||
            t("El documento falló al procesarse."),
          { id: toastId },
        );
        return;
      }

      toast.success(t("Documento publicado."), {
        id: toastId,
        action: {
          label: t("Ver"),
          onClick: () => router.push(documentHref(publishedDocument)),
        },
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("No pude subir el documento."),
        { id: toastId },
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <>
      <input
        accept={fileAccept}
        className="hidden"
        multiple
        onChange={(event) => {
          handleDocumentInputFiles(event.target.files);
          event.currentTarget.value = "";
        }}
        ref={pdfInputRef}
        type="file"
      />
      <input
        accept={imageAccept}
        className="hidden"
        multiple
        onChange={(event) => {
          void prepareImageUpload(Array.from(event.target.files || []));
          event.currentTarget.value = "";
        }}
        ref={imageInputRef}
        type="file"
      />
      <input
        accept={imageAccept}
        capture="environment"
        className="hidden"
        multiple
        onChange={(event) => {
          void prepareImageUpload(Array.from(event.target.files || []));
          event.currentTarget.value = "";
        }}
        ref={scanInputRef}
        type="file"
      />
      <input
        accept={imageAccept}
        capture="environment"
        className="hidden"
        multiple
        onChange={(event) => {
          void addImagePagesToDraft(Array.from(event.target.files || []));
          event.currentTarget.value = "";
        }}
        ref={addPageInputRef}
        type="file"
      />

      <Drawer
        open={isUploadDrawerOpen}
        onOpenChange={(open) => {
          if (open) {
            setIsUploadDrawerOpen(true);
            return;
          }

          closeUploadDrawer();
        }}
        showSwipeHandle={isMobile}
        swipeDirection={isMobile ? "down" : "right"}
      >
        <DrawerContent className="w-full data-[swipe-axis=x]:sm:!w-[400px] data-[swipe-axis=x]:sm:!max-w-[400px]">
          <DrawerHeader className="border-b p-6 pb-4 pr-14">
            <DrawerTitle>
              {preparingImagePages.length
                ? t("Preparando imágenes")
                : multiUploadDrafts.length
                  ? t("Revisa los documentos")
                  : t("Revisa tu documento")}
            </DrawerTitle>
            <DrawerDescription>
              {preparingImagePages.length
                ? t(
                    "Estamos convirtiendo las imágenes a un formato compatible para que puedas recortarlas.",
                  )
                : multiUploadDrafts.length
                  ? t(
                      "Confirma el lote antes de publicar. Seleccionar archivos no publica nada hasta que lo apruebes.",
                    )
                  : uploadDraft && isImageFile(uploadDraft.sourceFile)
                    ? uploadDraft.scanStage === "crop"
                      ? t(
                          "Paso 3: ajusta los puntos y continúa para aplicar el recorte.",
                        )
                      : t(
                          "Paso 4: revisa el documento final. Si se ve bien, publícalo.",
                        )
                    : t(
                        "Completa el contexto opcional y publica el documento.",
                      )}
            </DrawerDescription>
          </DrawerHeader>

          <DrawerBody>
            {preparingImagePages.length ? (
              <div className="flex flex-col gap-5 px-6">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner />
                  {t("Preparando imagenes", {
                    count: preparingImagePages.length,
                  })}
                </div>
                <ScrollArea className="min-w-0 py-1">
                  <div className="flex min-w-max gap-3">
                    {preparingImagePages.map((page, index) => (
                      <div
                        className="flex w-20 shrink-0 flex-col items-center gap-1.5"
                        key={page.id}
                      >
                        <div className="relative flex size-16 items-center justify-center overflow-hidden rounded-md border bg-muted/20">
                          {page.previewUrl ? (
                            <Image
                              alt={t("Imagen preparada con nombre", {
                                index: index + 1,
                                name: page.name,
                              })}
                              className="h-full w-full object-cover"
                              height={64}
                              src={page.previewUrl}
                              unoptimized
                              width={64}
                            />
                          ) : page.status === "error" ? (
                            <IconX />
                          ) : (
                            <Skeleton className="size-full" />
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {index + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                  <ScrollBar orientation="horizontal" />
                </ScrollArea>
              </div>
            ) : multiUploadDrafts.length ? (
              <div className="flex flex-col gap-4 px-6">
                <div className="flex flex-col gap-3">
                  {multiUploadDrafts.map((draft) => (
                    <MultiUploadDraftItem
                      draft={draft}
                      locale={currentLocale}
                      key={draft.id}
                      onRemove={() => removeMultiUploadDraft(draft.id)}
                      t={t}
                    />
                  ))}
                </div>
              </div>
            ) : uploadDraft ? (
              <div className="flex flex-col gap-5 px-6 ">
                <div className="flex flex-col gap-4">
                  <div className="flex min-h-[30svh] items-center justify-center">
                    {uploadDraft.scanStage === "preview" &&
                    isImageFile(uploadDraft.sourceFile) ? (
                      <div className="flex w-full flex-col items-center gap-3">
                        <div className="relative flex h-[50svh] w-full items-center justify-center overflow-visible p-0">
                          {uploadDraft.processedScanPreviewUrls.length > 1 ? (
                            <Button
                              aria-label={t("Ver imagen anterior")}
                              className="absolute left-0 top-1/2 -translate-y-1/2"
                              disabled={
                                uploadDraft.processedScanPreviewIndex === 0
                              }
                              onClick={() => navigateProcessedScanPreview(-1)}
                              size="icon-sm"
                              type="button"
                              variant="outline"
                            >
                              <IconChevronLeft />
                            </Button>
                          ) : null}
                          <div className="relative inline-flex max-h-full max-w-[calc(100%-5rem)] overflow-visible">
                            <Image
                              alt={`Preview final de ${uploadDraft.originalName}`}
                              className="block h-auto max-h-[50svh] w-auto max-w-full object-contain"
                              height={1600}
                              src={uploadDraft.previewUrl}
                              unoptimized
                              width={1200}
                            />
                          </div>
                          {uploadDraft.processedScanPreviewUrls.length > 1 ? (
                            <Button
                              aria-label={t("Ver imagen siguiente")}
                              className="absolute right-0 top-1/2 -translate-y-1/2"
                              disabled={
                                uploadDraft.processedScanPreviewIndex >=
                                uploadDraft.processedScanPreviewUrls.length - 1
                              }
                              onClick={() => navigateProcessedScanPreview(1)}
                              size="icon-sm"
                              type="button"
                              variant="outline"
                            >
                              <IconChevronRight />
                            </Button>
                          ) : null}
                        </div>
                        {uploadDraft.processedScanPreviewUrls.length > 1 ? (
                          <ScrollArea className="w-full min-w-0 py-1">
                            <div className="flex min-w-max gap-3">
                              {uploadDraft.processedScanPreviewUrls.map(
                                (previewUrl, index) => {
                                  const isActive =
                                    uploadDraft.processedScanPreviewIndex ===
                                    index;

                                  return (
                                    <button
                                      aria-label={t("Ver página recortada", {
                                        page: index + 1,
                                      })}
                                      className="flex w-16 shrink-0 flex-col items-center gap-1.5 outline-none"
                                      key={previewUrl}
                                      onClick={() =>
                                        selectProcessedScanPreview(index)
                                      }
                                      type="button"
                                    >
                                      <span
                                        className={cn(
                                          "relative block size-16 overflow-hidden rounded-md border bg-muted/20",
                                          isActive &&
                                            "border-primary ring-1 ring-primary/30",
                                        )}
                                      >
                                        <Image
                                          alt={`Página recortada ${index + 1}`}
                                          className="h-full w-full object-cover"
                                          height={64}
                                          src={previewUrl}
                                          unoptimized
                                          width={64}
                                        />
                                      </span>
                                      <span className="text-xs text-muted-foreground">
                                        {index + 1}
                                      </span>
                                    </button>
                                  );
                                },
                              )}
                            </div>
                            <ScrollBar orientation="horizontal" />
                          </ScrollArea>
                        ) : null}
                      </div>
                    ) : isPdfFile(uploadDraft.file) &&
                      uploadDraft.previewUrl ? (
                      <div className="relative aspect-[3/4] h-[50svh] max-h-[50svh] max-w-full overflow-hidden rounded-md">
                        <Image
                          alt={`Primera página de ${uploadDraft.originalName}`}
                          className="object-contain rounded-md overflow-hidden"
                          fill
                          sizes="(min-width: 1024px) 40vw, 90vw"
                          src={uploadDraft.previewUrl}
                          unoptimized
                        />
                      </div>
                    ) : isImageFile(uploadDraft.file) &&
                      uploadDraft.scanStage === "crop" ? (
                      <div className="flex h-[50svh] w-full items-center justify-center overflow-visible p-0">
                        <div className="relative inline-flex max-h-full max-w-full overflow-visible">
                          <Image
                            alt={`Preview de ${uploadDraft.originalName}`}
                            className="block h-auto max-h-[50svh] w-auto max-w-full rounded-md object-contain"
                            height={1600}
                            onLoad={measureCropPreview}
                            ref={cropPreviewImageRef}
                            src={uploadDraft.previewUrl}
                            unoptimized
                            width={1200}
                          />
                          <svg
                            aria-label={t("Ajustar recorte")}
                            className="absolute left-0 top-0 z-20 touch-none overflow-visible"
                            onPointerLeave={() => {
                              setActiveCropHandle(null);
                              setCropPointerPreviewPoint(null);
                              cropDragOffsetRef.current = { x: 0, y: 0 };
                            }}
                            onPointerMove={handleCropPointerMove}
                            onPointerUp={() => {
                              setActiveCropHandle(null);
                              setCropPointerPreviewPoint(null);
                              cropDragOffsetRef.current = { x: 0, y: 0 };
                            }}
                            preserveAspectRatio="none"
                            role="img"
                            style={{
                              height: cropPreviewSize.height || "100%",
                              width: cropPreviewSize.width || "100%",
                            }}
                            viewBox={`0 0 ${cropPreviewWidth} ${cropPreviewHeight}`}
                          >
                            <defs>
                              <mask id={cropMaskId}>
                                <rect
                                  fill="white"
                                  height={cropPreviewHeight}
                                  width={cropPreviewWidth}
                                />
                                <polygon
                                  fill="black"
                                  points={uploadDraft.cropPoints
                                    .map(
                                      (point) =>
                                        `${toCropPreviewX(point)},${toCropPreviewY(
                                          point,
                                        )}`,
                                    )
                                    .join(" ")}
                                />
                              </mask>
                            </defs>
                            <rect
                              className="fill-foreground opacity-50"
                              height={cropPreviewHeight}
                              mask={`url(#${cropMaskId})`}
                              width={cropPreviewWidth}
                            />
                            <polygon
                              className="fill-transparent stroke-white drop-shadow-sm"
                              points={uploadDraft.cropPoints
                                .map(
                                  (point) =>
                                    `${toCropPreviewX(point)},${toCropPreviewY(
                                      point,
                                    )}`,
                                )
                                .join(" ")}
                              strokeWidth={1}
                            />
                            {uploadDraft.cropPoints.map((point, index) => {
                              const isActiveCorner =
                                activeCropHandle?.type === "corner" &&
                                activeCropHandle.index === index;
                              const x = toCropPreviewX(point);
                              const y = toCropPreviewY(point);

                              return (
                                <g key={cropPointKeys[index]}>
                                  <circle
                                    className="fill-transparent stroke-white drop-shadow-sm"
                                    cx={x}
                                    cy={y}
                                    r={14}
                                    strokeWidth={1}
                                    style={{ opacity: isActiveCorner ? 0 : 1 }}
                                  />
                                  <circle
                                    className="cursor-grab fill-transparent active:cursor-grabbing"
                                    cx={x}
                                    cy={y}
                                    onPointerDown={(event) => {
                                      event.currentTarget.setPointerCapture(
                                        event.pointerId,
                                      );
                                      const rect =
                                        cropPreviewImageRef.current?.getBoundingClientRect() ??
                                        event.currentTarget.getBoundingClientRect();
                                      const pointerPoint = {
                                        x:
                                          (event.clientX - rect.left) /
                                          rect.width,
                                        y:
                                          (event.clientY - rect.top) /
                                          rect.height,
                                      };

                                      cropDragOffsetRef.current = {
                                        x: pointerPoint.x - point.x,
                                        y: pointerPoint.y - point.y,
                                      };
                                      setActiveCropHandle({
                                        type: "corner",
                                        index,
                                      });
                                      setCropPointerPreviewPoint(point);
                                    }}
                                    r={80}
                                    style={{ pointerEvents: "all" }}
                                  />
                                </g>
                              );
                            })}
                          </svg>
                          {activeCropHandle && cropPointerPreviewPoint ? (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute z-10 size-20 overflow-hidden rounded-full border-2 border-white bg-background shadow-lg"
                              style={{
                                backgroundImage: `url(${uploadDraft.previewUrl})`,
                                backgroundPosition: `${-(
                                  cropPointerPreviewPoint.x *
                                    cropPreviewSize.width *
                                    2 -
                                  40
                                )}px ${-(
                                  cropPointerPreviewPoint.y *
                                    cropPreviewSize.height *
                                    2 -
                                  40
                                )}px`,
                                backgroundRepeat: "no-repeat",
                                backgroundSize: `${cropPreviewSize.width * 2}px ${
                                  cropPreviewSize.height * 2
                                }px`,
                                left:
                                  cropPointerPreviewPoint.x *
                                  cropPreviewSize.width,
                                top:
                                  cropPointerPreviewPoint.y *
                                  cropPreviewSize.height,
                                transform: "translate(-50%, -50%)",
                              }}
                            ></div>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <div className="flex max-w-full flex-col items-center justify-center gap-4 p-4 text-center">
                        <DocumentFileCover
                          document={draftCoverDocument(uploadDraft)}
                          size="large"
                          variant="plain"
                        />
                        <p className="font-medium">
                          {uploadDraft.originalName}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-4 lg:shrink-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">
                      {isPdfFile(uploadDraft.file)
                        ? "PDF"
                        : isImageFile(uploadDraft.file)
                          ? t("Imagen")
                          : t("Archivo")}
                    </Badge>
                    <Badge variant="outline">
                      {t("paginas contador", { count: uploadDraft.pages })}
                    </Badge>
                    {uploadDraft.isAnalyzing ? (
                      <Badge variant="outline">{t("Leyendo documento")}</Badge>
                    ) : null}
                    {isImageFile(uploadDraft.sourceFile) ? (
                      <Badge variant="outline">
                        {uploadDraft.scanStage === "crop"
                          ? t("Paso 3 · Recorte")
                          : t("Paso 4 · Preview final")}
                      </Badge>
                    ) : null}
                  </div>

                  {isImageFile(uploadDraft.sourceFile) &&
                  uploadDraft.scanStage === "crop" ? (
                    <div className="flex w-full min-w-0 gap-3 py-1">
                      <div className="flex w-16 shrink-0 flex-col items-center gap-1.5">
                        <Button
                          aria-label={t("Agregar otra página")}
                          className="size-16"
                          disabled={isUploading || uploadDraft.isAnalyzing}
                          onClick={() => addPageInputRef.current?.click()}
                          size="icon"
                          type="button"
                          variant="outline"
                        >
                          <IconPlus />
                        </Button>
                        <span className="text-xs text-muted-foreground">
                          {t("Agregar")}
                        </span>
                      </div>
                      <ScrollArea className="scroll-fade-x min-w-0 flex-1">
                        <div className="flex min-w-max snap-x snap-mandatory gap-3">
                          {uploadDraft.imagePages.map((page, index) => {
                            const isActive =
                              uploadDraft.activeImagePageId === page.id;

                            return (
                              <button
                                aria-label={t("Seleccionar página", {
                                  page: index + 1,
                                })}
                                className="flex w-16 shrink-0 snap-start flex-col items-center gap-1.5 outline-none"
                                key={page.id}
                                onClick={() => selectImagePage(page.id)}
                                type="button"
                              >
                                <span
                                  className={cn(
                                    "relative block size-16 overflow-hidden rounded-md border bg-muted/20",
                                    isActive &&
                                      "border-primary ring-1 ring-primary/30",
                                  )}
                                >
                                  <Image
                                    alt={`Página ${index + 1}: ${page.originalName}`}
                                    className="h-full w-full object-cover"
                                    height={64}
                                    src={page.previewUrl}
                                    unoptimized
                                    width={64}
                                  />
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {index + 1}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <ScrollBar orientation="horizontal" />
                      </ScrollArea>
                    </div>
                  ) : null}

                  {isImageFile(uploadDraft.sourceFile) &&
                  uploadDraft.scanStage === "crop" ? (
                    <FieldSet>
                      <FieldGroup>
                        <Field>
                          <FieldLabel>{t("Ajustes de imagen")}</FieldLabel>
                          <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/30 p-3">
                            <div className="inline-flex items-center gap-2 text-sm">
                              <Switch
                                checked={uploadDraft.imageOptions.binarize}
                                onCheckedChange={(checked) =>
                                  reprocessImageDraft({
                                    binarize: Boolean(checked),
                                  })
                                }
                              />
                              <span>{t("Mejorar lectura")}</span>
                            </div>
                            <div className="inline-flex items-center gap-2 text-sm">
                              <Switch
                                checked={uploadDraft.imageOptions.invert}
                                onCheckedChange={(checked) =>
                                  reprocessImageDraft({
                                    invert: Boolean(checked),
                                  })
                                }
                              />
                              <span>{t("Invertir colores")}</span>
                            </div>
                          </div>
                          <FieldDescription>
                            {t(
                              "Prueba estos ajustes si la foto no se ve clara.",
                            )}
                          </FieldDescription>
                        </Field>
                        <Field>
                          <FieldLabel>
                            {t("Contraste")}:{" "}
                            {Math.round(
                              uploadDraft.imageOptions.contrast * 100,
                            )}
                            %
                          </FieldLabel>
                          <div className="flex items-center gap-3">
                            <Slider
                              min={80}
                              max={250}
                              step={5}
                              value={[
                                Math.round(
                                  uploadDraft.imageOptions.contrast * 100,
                                ),
                              ]}
                              onValueChange={(value) =>
                                reprocessImageDraft({
                                  contrast:
                                    (Array.isArray(value)
                                      ? value[0] || 100
                                      : value) / 100,
                                })
                              }
                            />
                          </div>
                        </Field>
                        <Field>
                          <FieldLabel>{t("Girar imagen")}</FieldLabel>
                          <div className="flex flex-wrap items-center gap-2">
                            {[0, 90, 180, 270].map((rotation) => (
                              <Button
                                key={rotation}
                                onClick={() =>
                                  reprocessImageDraft({
                                    rotation: rotation as 0 | 90 | 180 | 270,
                                  })
                                }
                                size="sm"
                                type="button"
                                variant={
                                  uploadDraft.imageOptions.rotation === rotation
                                    ? "default"
                                    : "outline"
                                }
                              >
                                <IconRotateClockwise data-icon="inline-start" />
                                {rotation}°
                              </Button>
                            ))}
                          </div>
                        </Field>
                      </FieldGroup>
                    </FieldSet>
                  ) : null}

                  <Field>
                    <FieldLabel>
                      {t("Contexto para la IA (opcional)")}
                    </FieldLabel>
                    <Textarea
                      onChange={(event) =>
                        updateUploadDraft({ aiContext: event.target.value })
                      }
                      placeholder={t(
                        "Explica de qué trata el documento si el OCR no lo detecta bien. Esto no reemplaza la descripción visible; ayuda a la IA a responder mejor.",
                      )}
                      value={uploadDraft.aiContext}
                    />
                  </Field>
                </div>
              </div>
            ) : null}
          </DrawerBody>

          <DrawerFooter className="border-t p-6 pt-4">
            {preparingImagePages.length ? (
              <Button disabled>
                <Spinner />
                {t("Preparando imágenes...")}
              </Button>
            ) : multiUploadDrafts.length ? (
              <Button disabled={isUploading} onClick={publishMultipleFiles}>
                {isUploading ? (
                  <Spinner />
                ) : (
                  <IconUpload data-icon="inline-start" />
                )}
                {isUploading
                  ? t("Publicando...")
                  : `Publicar ${multiUploadDrafts.length} documento${
                      multiUploadDrafts.length === 1 ? "" : "s"
                    }`}
              </Button>
            ) : uploadDraft &&
              isImageFile(uploadDraft.sourceFile) &&
              uploadDraft.scanStage === "crop" ? (
              <Button
                disabled={isUploading || uploadDraft.isAnalyzing}
                onClick={applyScanCropToDraft}
              >
                {isUploading || uploadDraft.isAnalyzing ? (
                  <Spinner />
                ) : (
                  <IconUpload data-icon="inline-start" />
                )}
                {isUploading || uploadDraft.isAnalyzing
                  ? "Aplicando recorte..."
                  : "Continuar y aplicar recorte"}
              </Button>
            ) : (
              <Button
                disabled={
                  isUploading || uploadDraft?.isAnalyzing || !uploadDraft
                }
                onClick={publishUploadDraft}
              >
                {isUploading || uploadDraft?.isAnalyzing ? (
                  <Spinner />
                ) : (
                  <IconUpload data-icon="inline-start" />
                )}
                {isUploading || uploadDraft?.isAnalyzing
                  ? t("Publicando...")
                  : uploadDraft && isImageFile(uploadDraft.sourceFile)
                    ? t("Paso 5 · Publicar")
                    : t("Publicar documento")}
              </Button>
            )}
            {uploadDraft &&
            isImageFile(uploadDraft.sourceFile) &&
            uploadDraft.scanStage === "preview" ? (
              <Button
                disabled={isUploading || uploadDraft.isAnalyzing}
                onClick={returnToScanCrop}
                variant="outline"
              >
                {t("Ajustar recorte")}
              </Button>
            ) : null}
            <Button
              disabled={isUploading}
              onClick={closeUploadDrawer}
              variant="outline"
            >
              {t("Cancelar")}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
