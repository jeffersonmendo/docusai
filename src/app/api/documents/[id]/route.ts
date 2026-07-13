import { NextResponse } from "next/server";
import { z } from "zod";

import {
  DOCUMENT_DETAIL_SELECT,
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  mapDocument,
  updateSupabaseDocument,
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
  const { data, error } = await supabase
    .from("documents")
    .select(DOCUMENT_DETAIL_SELECT)
    .eq("id", id)
    .eq("organization_id", context.organizationId)
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Documento no encontrado." },
      { status: 404 },
    );
  }

  await supabase
    .from("documents")
    .update({ last_opened_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", context.organizationId);

  return NextResponse.json({ document: mapDocument(data) });
}

const updateDocumentSchema = z.object({
  folderId: z.string().uuid().nullable().optional(),
  isFavorite: z.boolean().optional(),
  userNotes: z.string().trim().max(2000).nullable().optional(),
});

export async function PATCH(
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

  const parsed = updateDocumentSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos de documento inválidos." },
      { status: 400 },
    );
  }

  try {
    const { id } = await params;
    const document = await updateSupabaseDocument({
      supabase,
      documentId: id,
      organizationId: context.organizationId,
      ...("folderId" in parsed.data ? { folderId: parsed.data.folderId } : {}),
      ...(typeof parsed.data.isFavorite === "boolean"
        ? { isFavorite: parsed.data.isFavorite }
        : {}),
      ...("userNotes" in parsed.data
        ? { userNotes: parsed.data.userNotes }
        : {}),
    });

    return NextResponse.json({ document });
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error ? caught.message : "Documento no encontrado.",
      },
      { status: 404 },
    );
  }
}
