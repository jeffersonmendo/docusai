import { NextResponse } from "next/server";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  listDocumentCodes,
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
  const codes = await listDocumentCodes({
    supabase,
    organizationId: context.organizationId,
    documentId: id,
  });

  return NextResponse.json({ codes });
}
