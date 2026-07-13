"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  IconDotsVertical,
  IconDownload,
  IconEye,
  IconShare,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress";
import { useIsMobile } from "@/hooks/use-mobile";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";
import { DocumentPreview } from "./document-preview";
import { DocumentShareDialog } from "./document-share-dialog";

function formatFileSize(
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

function formatDocumentDate(
  value: string | null | undefined,
  locale: string,
  t: (key: string) => string,
) {
  if (!value) {
    return t("Sin dato");
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
  }).format(new Date(value));
}

function documentExtension(document: DocusDocumentRecord) {
  const extensions: Record<string, string> = {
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

  return extensions[document.fileType] || document.fileType.toUpperCase();
}

function processingStageLabel(
  document: DocusDocumentRecord,
  t: (key: string) => string,
) {
  if (document.status === "uploading") {
    return t("Subiendo");
  }

  const labels: Partial<
    Record<NonNullable<DocusDocumentRecord["processingStage"]>, string>
  > = {
    uploaded: "En cola",
    thumbnail_created: "Miniatura lista",
    text_extracting: "Extrayendo texto",
    ocr_running: "Leyendo con OCR",
    text_extracted: "Texto extraído",
    metadata_generating: "Generando metadata IA",
    metadata_generated: "Metadata IA lista",
    embeddings_generating: "Preparando búsqueda IA",
    embeddings_generated: "Búsqueda IA lista",
    folder_assigning: "Organizando carpeta",
    folder_assigned: "Carpeta asignada",
    ready: "Listo",
    failed: "Falló",
  };

  return t(labels[document.processingStage || "uploaded"] || "Procesando");
}

function processingStageProgress(document: DocusDocumentRecord) {
  const progress: Partial<
    Record<NonNullable<DocusDocumentRecord["processingStage"]>, number>
  > = {
    uploaded: 10,
    thumbnail_created: 15,
    text_extracting: 25,
    ocr_running: 40,
    text_extracted: 55,
    metadata_generating: 65,
    metadata_generated: 75,
    embeddings_generating: 85,
    embeddings_generated: 92,
    folder_assigning: 96,
    folder_assigned: 98,
    ready: 100,
    failed: 100,
  };

  return document.status === "uploading"
    ? 5
    : progress[document.processingStage || "uploaded"] || 20;
}

export function DocumentCard({
  document,
  compact = false,
  orgSlug,
}: {
  document: DocusDocumentRecord;
  compact?: boolean;
  orgSlug?: string;
}) {
  const [isViewOpen, setIsViewOpen] = useState(false);
  const { i18n, t } = useTranslation("common");
  const locale = i18n.language === "en" ? "en" : "es";
  const isMobile = useIsMobile();
  const [isShareOpen, setIsShareOpen] = useState(false);
  const isProcessing =
    document.status === "processing" || document.status === "uploading";
  const isFailed = document.status === "failed";
  const organizationQuery = orgSlug ? `?orgSlug=${orgSlug}` : "";
  const compactMetadata = [
    formatFileSize(document.fileSizeBytes, locale, t),
    `${document.pages} ${document.pages === 1 ? t("página") : t("páginas")}`,
    formatDocumentDate(document.createdAt, locale, t),
  ];
  const mediaVariant = compact ? "default" : "image";
  const mediaClassName = compact
    ? document.fileType === "image"
      ? "h-14 w-10 overflow-hidden rounded-md bg-muted/30"
      : "h-14 w-10 overflow-visible"
    : undefined;

  const downloadDocument = () => {
    window.open(
      `/api/documents/${document.id}/download${organizationQuery}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <>
      <Item
        className={compact ? "min-w-0 gap-2 px-2 py-2" : "min-w-0"}
        size={compact ? "sm" : "default"}
        variant="outline"
      >
        <ItemMedia className={mediaClassName} variant={mediaVariant}>
          <DocumentPreview
            className={
              compact && document.fileType === "image"
                ? "object-contain"
                : undefined
            }
            document={document}
            orgSlug={orgSlug}
            size={compact ? "compact" : "default"}
          />
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="max-w-full truncate">
            {document.title}
          </ItemTitle>
          <ItemDescription className={compact ? "line-clamp-1" : undefined}>
            {isFailed
              ? document.processingError || t("Falló el procesamiento.")
              : isProcessing
                ? processingStageLabel(document, t)
                : compact
                  ? document.aiSummary || document.description
                  : document.description}
          </ItemDescription>
          {isProcessing ? (
            <Progress
              aria-label={processingStageLabel(document, t)}
              className="mt-2 gap-1"
              value={processingStageProgress(document)}
            >
              <ProgressLabel>{processingStageLabel(document, t)}</ProgressLabel>
              <ProgressValue />
            </Progress>
          ) : null}
          {compact ? (
            <div className="flex min-w-0 flex-wrap items-center gap-1 text-muted-foreground text-[0.7rem]">
              {compactMetadata.map((item) => (
                <span className="truncate" key={item}>
                  {item}
                </span>
              ))}
            </div>
          ) : null}
        </ItemContent>
        <ItemActions className={compact ? "gap-1 self-start" : undefined}>
          <Badge variant="outline">{documentExtension(document)}</Badge>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button size="icon-sm" variant="ghost" />}
            >
              <IconDotsVertical />
              <span className="sr-only">{t("Acciones")}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setIsViewOpen(true)}>
                  <IconEye />
                  {t("Ver")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setIsShareOpen(true)}>
                  <IconShare />
                  {t("Compartir")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!document.allowDownload || isFailed || isProcessing}
                  onClick={downloadDocument}
                >
                  <IconDownload />
                  {t("Descargar")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </ItemActions>
      </Item>

      <Drawer
        open={isViewOpen}
        onOpenChange={setIsViewOpen}
        showSwipeHandle={isMobile}
        swipeDirection={isMobile ? "down" : "right"}
      >
        <DrawerContent className="w-full data-[swipe-axis=x]:sm:!w-[400px] data-[swipe-axis=x]:sm:!max-w-[400px]">
          <DrawerHeader className="border-b p-6 pb-4 pr-14">
            <DrawerTitle>{document.title}</DrawerTitle>
            <DrawerDescription>
              {document.description || document.aiSummary}
            </DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="flex flex-col gap-6 px-6">
            <div className="flex min-h-[18rem] items-center justify-center overflow-hidden">
              <div className="relative flex h-[18rem] w-full max-w-sm items-center justify-center overflow-hidden">
                <DocumentPreview
                  className="rounded-md"
                  document={document}
                  mode="thumbnail"
                  orgSlug={orgSlug}
                  size="large"
                />
              </div>
            </div>

            <section className="flex flex-col gap-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{documentExtension(document)}</Badge>
                <Badge variant="secondary">{document.category}</Badge>
                {isFailed ? (
                  <Badge variant="destructive">{t("Error")}</Badge>
                ) : null}
                {isProcessing ? (
                  <Badge variant="outline">
                    {processingStageLabel(document, t)}
                  </Badge>
                ) : null}
              </div>

              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1 border-b pb-3">
                  <dt className="text-muted-foreground text-xs">{t("Tipo")}</dt>
                  <dd className="font-medium">{documentExtension(document)}</dd>
                </div>
                <div className="flex flex-col gap-1 border-b pb-3">
                  <dt className="text-muted-foreground text-xs">
                    {t("Categoría")}
                  </dt>
                  <dd className="font-medium">{document.category}</dd>
                </div>
                <div className="flex flex-col gap-1 border-b pb-3">
                  <dt className="text-muted-foreground text-xs">
                    {t("Páginas")}
                  </dt>
                  <dd className="font-medium">{document.pages}</dd>
                </div>
                <div className="flex flex-col gap-1 border-b pb-3">
                  <dt className="text-muted-foreground text-xs">
                    {t("Tamaño")}
                  </dt>
                  <dd className="font-medium">
                    {formatFileSize(document.fileSizeBytes, locale, t)}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 border-b pb-3">
                  <dt className="text-muted-foreground text-xs">
                    {t("Subido")}
                  </dt>
                  <dd className="font-medium">
                    {formatDocumentDate(document.createdAt, locale, t)}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 border-b pb-3">
                  <dt className="text-muted-foreground text-xs">
                    {t("Actualizado")}
                  </dt>
                  <dd className="font-medium">
                    {formatDocumentDate(document.updatedAt, locale, t)}
                  </dd>
                </div>
              </dl>

              {document.tags.length ? (
                <div className="flex flex-col gap-2">
                  <p className="font-medium text-sm">{t("Tags")}</p>
                  <div className="flex flex-wrap gap-1">
                    {document.tags.map((tag) => (
                      <Badge key={tag} variant="secondary">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}

              {document.aiContext ? (
                <div className="flex flex-col gap-1">
                  <p className="font-medium text-sm">{t("Contexto para IA")}</p>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {document.aiContext}
                  </p>
                </div>
              ) : null}
            </section>
          </DrawerBody>
          <DrawerFooter className="border-t p-6 pt-4">
            <Button onClick={() => setIsShareOpen(true)} variant="outline">
              <IconShare data-icon="inline-start" />
              {t("Compartir")}
            </Button>
            <Button
              disabled={!document.allowDownload}
              onClick={downloadDocument}
            >
              <IconDownload data-icon="inline-start" />
              {t("Descargar")}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <DocumentShareDialog
        document={document}
        onOpenChange={setIsShareOpen}
        open={isShareOpen}
        orgSlug={orgSlug}
      />
    </>
  );
}
