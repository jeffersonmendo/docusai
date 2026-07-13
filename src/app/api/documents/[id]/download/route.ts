import { NextResponse } from "next/server";

import {
  buildDocumentDownloadFileName,
  contentType,
} from "@/lib/docusai/document-download-name";
import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase no está configurado." },
      { status: 503 },
    );
  }

  const context = await getCurrentUserAndOrganization(supabase, {
    organizationSlug: getOrganizationSlugFromRequest(request),
  });

  if (!context?.organizationId) {
    return NextResponse.json(
      { error: "Debes iniciar sesión." },
      { status: 401 },
    );
  }

  const { id } = await params;
  const { data: document, error } = await supabase
    .from("documents")
    .select(
      "title, file_type, category, detected_date, original_file_path, allow_download",
    )
    .eq("id", id)
    .eq("organization_id", context.organizationId)
    .single();

  if (error || !document) {
    return NextResponse.json(
      { error: "Documento no encontrado." },
      { status: 404 },
    );
  }

  if (!document.allow_download) {
    return NextResponse.json(
      { error: "Este documento no permite descarga." },
      { status: 403 },
    );
  }

  const { data: file, error: downloadError } = await supabase.storage
    .from("document-originals")
    .download(document.original_file_path);

  if (downloadError || !file) {
    return NextResponse.json(
      { error: downloadError?.message || "Archivo no encontrado." },
      { status: 404 },
    );
  }

  return new Response(file, {
    headers: {
      "Content-Disposition": `attachment; filename="${buildDocumentDownloadFileName(
        {
          title: document.title,
          fileType: document.file_type,
          category: document.category,
          detectedDate: document.detected_date,
        },
      )}"`,
      "Content-Type": contentType(document.file_type),
    },
  });
}
