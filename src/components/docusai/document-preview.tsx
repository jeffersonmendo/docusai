"use client";

import Image from "next/image";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Progress, ProgressValue } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";
import { cn } from "@/lib/utils";
import {
  DocumentFileCover,
  isDocumentThumbnailEligible,
} from "./document-file-cover";

export function isDocumentFullPreviewEligible(document: DocusDocumentRecord) {
  return document.fileType === "pdf" || document.fileType === "image";
}

function processingStageProgress(document: DocusDocumentRecord) {
  const progress: Partial<
    Record<NonNullable<DocusDocumentRecord["processingStage"]>, number>
  > = {
    uploaded: 10,
    text_extracting: 25,
    ocr_running: 40,
    thumbnail_created: 50,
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

export function DocumentPreview({
  className,
  document,
  frameClassName,
  mode = "thumbnail",
  orgSlug,
  size = "default",
}: {
  className?: string;
  document: DocusDocumentRecord;
  frameClassName?: string;
  mode?: "thumbnail" | "full";
  orgSlug?: string;
  size?: "compact" | "default" | "grid" | "large";
}) {
  const { t } = useTranslation("common");
  const isProcessing =
    document.status === "processing" || document.status === "uploading";
  const assetSearchParams = new URLSearchParams();

  if (orgSlug) {
    assetSearchParams.set("orgSlug", orgSlug);
  }

  assetSearchParams.set(
    "v",
    document.updatedAt || document.thumbnailPath || document.id,
  );

  const assetQuery = `?${assetSearchParams.toString()}`;
  const previewUrl = `/api/documents/${document.id}/preview${assetQuery}`;
  const coverUrl = `/api/documents/${document.id}/cover${assetQuery}`;
  const assetKey = `${document.id}:${mode}:${orgSlug || ""}:${document.updatedAt || ""}`;
  const [assetState, setAssetState] = useState({
    failed: false,
    key: assetKey,
    loaded: false,
  });
  const assetFailed = assetState.key === assetKey && assetState.failed;
  const assetLoaded = assetState.key === assetKey && assetState.loaded;
  const canUseThumbnail = isDocumentThumbnailEligible(document);
  const canUseFullPreview = isDocumentFullPreviewEligible(document);

  if (isProcessing) {
    const progress = processingStageProgress(document);

    return (
      <span
        className={cn(
          "relative flex size-full min-w-0 flex-col items-center justify-center overflow-hidden rounded-md bg-muted/40 text-center",
          className,
        )}
      >
        <Spinner className="text-muted-foreground" />
        <Progress
          aria-label={t("Progreso de procesamiento")}
          className="absolute inset-x-0 bottom-0 w-full gap-0"
          value={progress}
        >
          <ProgressValue className="-top-7 absolute left-1/2 ml-0 -translate-x-1/2 rounded-full text-center" />
        </Progress>
      </span>
    );
  }

  if (mode === "full" && canUseFullPreview && !assetFailed) {
    if (document.fileType === "image") {
      return (
        <Image
          alt={document.title}
          className={cn("h-full w-full object-contain", className)}
          height={1600}
          onError={() =>
            setAssetState({ failed: true, key: assetKey, loaded: false })
          }
          src={previewUrl}
          unoptimized
          width={1200}
        />
      );
    }

    return (
      <iframe
        className={cn("h-full w-full bg-background", className)}
        src={previewUrl}
        title={document.title}
      />
    );
  }

  if (mode === "thumbnail" && canUseThumbnail && !assetFailed) {
    return (
      <span className={cn("relative block size-full", frameClassName)}>
        {!assetLoaded ? (
          <span className="absolute inset-0 flex items-center justify-center">
            <DocumentFileCover
              className={className}
              document={document}
              size={size}
            />
          </span>
        ) : null}
        <Image
          alt={`Preview de ${document.title}`}
          className={cn(
            "object-contain transition-opacity duration-200",
            assetLoaded ? "opacity-100" : "opacity-0",
            className,
          )}
          fill
          onError={() =>
            setAssetState({ failed: true, key: assetKey, loaded: false })
          }
          onLoad={() =>
            setAssetState({ failed: false, key: assetKey, loaded: true })
          }
          sizes="(min-width: 1280px) 12rem, (min-width: 768px) 25vw, 50vw"
          src={coverUrl}
          unoptimized
        />
      </span>
    );
  }

  if (mode === "thumbnail" && document.fileType === "image" && !assetFailed) {
    return (
      <span className={cn("relative block size-full", frameClassName)}>
        {!assetLoaded ? (
          <span className="absolute inset-0 flex items-center justify-center">
            <DocumentFileCover
              className={className}
              document={document}
              size={size}
            />
          </span>
        ) : null}
        <Image
          alt={`Preview de ${document.title}`}
          className={cn(
            "object-contain transition-opacity duration-200",
            assetLoaded ? "opacity-100" : "opacity-0",
            className,
          )}
          fill
          onError={() =>
            setAssetState({ failed: true, key: assetKey, loaded: false })
          }
          onLoad={() =>
            setAssetState({ failed: false, key: assetKey, loaded: true })
          }
          sizes="(min-width: 1280px) 12rem, (min-width: 768px) 25vw, 50vw"
          src={previewUrl}
          unoptimized
        />
      </span>
    );
  }

  return (
    <DocumentFileCover className={className} document={document} size={size} />
  );
}
