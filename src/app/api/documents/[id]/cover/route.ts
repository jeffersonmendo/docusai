import { NextResponse } from "next/server";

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
    .select("file_type, thumbnail_path")
    .eq("id", id)
    .eq("organization_id", context.organizationId)
    .single();

  if (error || !document) {
    return NextResponse.json(
      { error: "Documento no encontrado." },
      { status: 404 },
    );
  }

  if (document.file_type !== "pdf" || !document.thumbnail_path) {
    return NextResponse.json(
      { error: "El documento no tiene portada generada." },
      { status: 404 },
    );
  }

  const { data: thumbnail, error: thumbnailError } = await supabase.storage
    .from("document-thumbnails")
    .download(document.thumbnail_path);

  if (thumbnailError || !thumbnail) {
    return NextResponse.json(
      { error: thumbnailError?.message || "Portada no encontrada." },
      { status: 404 },
    );
  }

  return new Response(thumbnail, {
    headers: {
      "Cache-Control": "private, max-age=86400, stale-while-revalidate=604800",
      "Content-Type": thumbnail.type || "image/jpeg",
    },
  });
}
