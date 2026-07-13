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

  const document = access.link.documents;

  if (!access.link.allow_download || !document.allow_download) {
    return NextResponse.json(
      { error: "Este enlace no permite descarga." },
      { status: 403 },
    );
  }

  const supabase = createAdminClient();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase secret key no está configurada." },
      { status: 503 },
    );
  }

  const { data: file, error } = await supabase.storage
    .from("document-originals")
    .download(document.original_file_path);

  if (error || !file) {
    return NextResponse.json(
      { error: error?.message || "Archivo no encontrado." },
      { status: 404 },
    );
  }

  return new Response(file, {
    headers: {
      "Content-Disposition": `attachment; filename="${safeFileName(
        document.title,
        document.file_type,
        document.category,
        document.detected_date,
      )}"`,
      "Content-Type": contentType(document.file_type),
    },
  });
}
