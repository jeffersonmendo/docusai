import { NextResponse } from "next/server";

import {
  DOCUMENT_CONTENT_SELECT,
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

type DocumentContentRow = {
  id: string;
  organization_id: string;
  extracted_text: string | null;
  extracted_text_character_count?: number | null;
  document_pages?: Array<{
    page_number: number | null;
    text: string | null;
  }> | null;
};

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
  const { data, error } = await supabase
    .from("documents")
    .select(DOCUMENT_CONTENT_SELECT)
    .eq("id", id)
    .eq("organization_id", context.organizationId)
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Documento no encontrado." },
      { status: 404 },
    );
  }

  const row = data as DocumentContentRow;
  const pages = (row.document_pages || [])
    .map((page, index) => ({
      page:
        typeof page.page_number === "number" && page.page_number > 0
          ? page.page_number
          : index + 1,
      text: page.text || "",
    }))
    .sort((left, right) => left.page - right.page);
  const extractedText = row.extracted_text || "";

  return NextResponse.json({
    content: {
      documentId: row.id,
      extractedText,
      characterCount:
        row.extracted_text_character_count ?? extractedText.length,
      pages,
    },
  });
}
