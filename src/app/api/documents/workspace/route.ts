import { NextResponse } from "next/server";
import { normalizeDocumentPageRequest } from "@/lib/docusai/document-pagination";
import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  listSupabaseDocumentsPage,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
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

  try {
    const { searchParams } = new URL(request.url);
    const page = normalizeDocumentPageRequest(
      searchParams.get("offset"),
      searchParams.get("limit"),
    );
    const requestedFolderId = searchParams.get("folderId")?.trim() || null;
    const folderId = requestedFolderId === "root" ? null : requestedFolderId;
    const documents = await listSupabaseDocumentsPage({
      supabase,
      organizationId: context.organizationId,
      folderId,
      ...page,
    });

    return NextResponse.json(documents);
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error
            ? caught.message
            : "No pude cargar documentos.",
      },
      { status: 500 },
    );
  }
}
