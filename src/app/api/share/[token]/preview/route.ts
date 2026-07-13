import { NextResponse } from "next/server";

import {
  contentType,
  getSharedLinkAccess,
  safeFileName,
} from "@/lib/docusai/shared-link-access";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const access = await getSharedLinkAccess({ request, token });

  if (!access.ok) {
    return access.response;
  }

  const supabase = createAdminClient();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase secret key no está configurada." },
      { status: 503 },
    );
  }

  const document = access.link.documents;
  const hasProcessedPreview = Boolean(document.processed_file_path);
  const previewPath =
    document.processed_file_path || document.original_file_path;
  const previewFileType = hasProcessedPreview ? "pdf" : document.file_type;
  const previewBucket = hasProcessedPreview
    ? "document-processed"
    : "document-originals";
  const { data: file, error } = await supabase.storage
    .from(previewBucket)
    .download(previewPath);

  if (error || !file) {
    return NextResponse.json(
      { error: error?.message || "Archivo no encontrado." },
      { status: 404 },
    );
  }

  return new Response(file, {
    headers: {
      "Content-Disposition": `inline; filename="${safeFileName(
        document.title,
        previewFileType,
        document.category,
        document.detected_date,
      )}"`,
      "Content-Type": contentType(previewFileType, true),
    },
  });
}
