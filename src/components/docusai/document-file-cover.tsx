"use client";

import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";
import { cn } from "@/lib/utils";

const fileTypeLabels: Record<DocusDocumentRecord["fileType"], string> = {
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

const fileTypeNames: Record<DocusDocumentRecord["fileType"], string> = {
  pdf: "PDF",
  word: "Word",
  excel: "Excel",
  powerpoint: "PowerPoint",
  text: "Texto",
  markdown: "Markdown",
  csv: "CSV",
  rtf: "RTF",
  image: "Imagen",
};

const fileTypeTextColors: Record<DocusDocumentRecord["fileType"], string> = {
  pdf: "text-red-600",
  word: "text-blue-700",
  excel: "text-green-700",
  powerpoint: "text-orange-600",
  text: "text-slate-700",
  markdown: "text-sky-700",
  csv: "text-cyan-700",
  rtf: "text-purple-700",
  image: "text-pink-600",
};

const fileTypeTintColors: Record<DocusDocumentRecord["fileType"], string> = {
  pdf: "#dc2626",
  word: "#1d4ed8",
  excel: "#15803d",
  powerpoint: "#ea580c",
  text: "#475569",
  markdown: "#0284c7",
  csv: "#0891b2",
  rtf: "#7e22ce",
  image: "#db2777",
};

const fileTypeTintFoldColors: Record<DocusDocumentRecord["fileType"], string> =
  {
    pdf: "#b91c1c",
    word: "#1e40af",
    excel: "#166534",
    powerpoint: "#c2410c",
    text: "#334155",
    markdown: "#0369a1",
    csv: "#0e7490",
    rtf: "#6b21a8",
    image: "#be185d",
  };

export function isDocumentThumbnailEligible(document: DocusDocumentRecord) {
  return Boolean(document.thumbnailPath) && document.fileType === "pdf";
}

export function DocumentFileCover({
  className,
  document,
  size = "default",
  variant = "plain",
}: {
  className?: string;
  document: DocusDocumentRecord;
  size?: "compact" | "default" | "grid" | "large" | "sidebar";
  variant?: "plain" | "tinted";
}) {
  const { t } = useTranslation("common");
  const label = fileTypeLabels[document.fileType] || document.fileType;
  const name = t(fileTypeNames[document.fileType] || document.fileType);
  const textColor = fileTypeTextColors[document.fileType] || "text-foreground";
  const isTinted = variant === "tinted";
  const isCompact = size === "compact";
  const isSidebar = size === "sidebar";
  const isGrid = size === "grid";
  const isLarge = size === "large";
  const gradientId = useId().replace(/:/g, "");
  const foldHighlightId = `${gradientId}-fold-highlight`;
  const foldShadowId = `${gradientId}-fold-shadow`;
  const foldSurfaceId = `${gradientId}-fold-surface`;
  const foldCreaseId = `${gradientId}-fold-crease`;
  const foldCastShadowId = `${gradientId}-fold-cast-shadow`;
  const foldDropShadowId = `${gradientId}-fold-drop-shadow`;
  const pageFill = isTinted
    ? fileTypeTintColors[document.fileType] || "#f8fafc"
    : "white";
  const foldFill = isTinted
    ? fileTypeTintFoldColors[document.fileType] || "#e2e8f0"
    : `url(#${foldHighlightId})`;
  const foldSurfaceFill = isTinted
    ? fileTypeTintFoldColors[document.fileType] || "#e2e8f0"
    : `url(#${foldSurfaceId})`;

  return (
    <span
      aria-label={t("Archivo con tipo", { type: name })}
      className={cn(
        "flex size-full items-center justify-center",
        isCompact && "size-9",
        isSidebar && "size-5",
        className,
      )}
      role="img"
    >
      <svg
        aria-hidden="true"
        className={cn(
          "overflow-visible",
          isSidebar
            ? "drop-shadow-[0_0.5px_1px_rgba(15,23,42,0.05)]"
            : "drop-shadow-[0_2px_4px_rgba(15,23,42,0.06)]",
          isCompact && "h-14",
          isSidebar && "h-5",
          isGrid && "h-[112px]",
          isLarge && "h-[180px]",
          !isCompact && !isSidebar && !isGrid && !isLarge && "h-20",
        )}
        fill="none"
        viewBox="0 0 108 128"
      >
        <path
          d="M16 4H74L96 26V120Q96 124 92 124H16Q12 124 12 120V8Q12 4 16 4Z"
          fill={pageFill}
        />
        <path d="M74 4V26H96L74 4Z" fill={foldFill} />
        <path
          d="M72.5 5.5L97.5 30.5L96 26L74 4L72.5 5.5Z"
          fill={`url(#${foldCastShadowId})`}
          opacity="0.72"
        />
        <path
          d="M74 26H96L74 4V26Z"
          fill={foldSurfaceFill}
          filter={`url(#${foldDropShadowId})`}
          opacity="0.98"
        />
        <path
          d="M74 26L96 26"
          stroke={`url(#${foldShadowId})`}
          strokeLinecap="round"
          strokeWidth="2"
        />
        <path
          d="M74 5L95 26"
          stroke={`url(#${foldCreaseId})`}
          strokeLinecap="round"
          strokeWidth="1.65"
          opacity="0.62"
        />
        <defs>
          <filter
            colorInterpolationFilters="sRGB"
            filterUnits="userSpaceOnUse"
            height="30"
            id={foldDropShadowId}
            width="30"
            x="70"
            y="2"
          >
            <feDropShadow
              dx={isSidebar ? "-0.2" : "-0.6"}
              dy={isSidebar ? "0.35" : "0.9"}
              floodColor="#0f172a"
              floodOpacity={isSidebar ? "0.04" : "0.08"}
              stdDeviation={isSidebar ? "0.2" : "0.55"}
            />
          </filter>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={foldHighlightId}
            x1="74"
            x2="96"
            y1="4"
            y2="26"
          >
            <stop stopColor="#ffffff" />
            <stop offset="0.54" stopColor="#ffffff" />
            <stop offset="1" stopColor="#f1f5f9" />
          </linearGradient>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={foldSurfaceId}
            x1="77"
            x2="96"
            y1="8"
            y2="28"
          >
            <stop stopColor="#ffffff" />
            <stop offset="0.62" stopColor="#f8fafc" />
            <stop offset="1" stopColor="#cbd5e1" />
          </linearGradient>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={foldShadowId}
            x1="74"
            x2="96"
            y1="26"
            y2="26"
          >
            <stop stopColor="#cbd5e1" stopOpacity="0" />
            <stop offset="1" stopColor="#64748b" stopOpacity="0.26" />
          </linearGradient>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={foldCreaseId}
            x1="74"
            x2="96"
            y1="4"
            y2="26"
          >
            <stop stopColor="#ffffff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#cbd5e1" stopOpacity="0.56" />
            <stop offset="1" stopColor="#64748b" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={foldCastShadowId}
            x1="73"
            x2="98"
            y1="5"
            y2="31"
          >
            <stop stopColor="#0f172a" stopOpacity="0" />
            <stop offset="0.72" stopColor="#0f172a" stopOpacity="0.10" />
            <stop offset="1" stopColor="#0f172a" stopOpacity="0" />
          </linearGradient>
        </defs>
        {!isSidebar ? (
          <text
            className={cn(
              "font-bold",
              textColor,
              isCompact ? "text-[18px]" : "text-[16px]",
              isGrid && "text-[20px]",
              isLarge && "text-[24px]",
            )}
            dominantBaseline="middle"
            fill="currentColor"
            textAnchor="middle"
            x="54"
            y="66"
          >
            {label}
          </text>
        ) : null}
      </svg>
    </span>
  );
}
