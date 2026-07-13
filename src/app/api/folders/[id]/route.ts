import { NextResponse } from "next/server";
import { z } from "zod";

import {
  deleteSupabaseFolder,
  updateSupabaseFolder,
} from "@/lib/docusai/folder-actions";
import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  getSupabaseFolder,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

const updateFolderSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

async function getRequiredSupabaseContext(request: Request) {
  const supabase = await createClient();

  if (!supabase) {
    return {
      error: NextResponse.json(
        { error: "Supabase no está configurado." },
        { status: 503 },
      ),
      supabase: null,
      context: null,
    };
  }

  const context = await getCurrentUserAndOrganization(supabase, {
    organizationSlug: getOrganizationSlugFromRequest(request),
  });

  if (!context?.organizationId || !context.userId) {
    return {
      error: NextResponse.json(
        { error: "Debes iniciar sesión." },
        { status: 401 },
      ),
      supabase: null,
      context: null,
    };
  }

  return { error: null, supabase, context };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  try {
    const { id } = await params;
    const folder = await getSupabaseFolder({
      supabase,
      folderId: id,
      organizationId: context.organizationId,
    });

    return NextResponse.json({ folder });
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error ? caught.message : "Carpeta no encontrada.",
      },
      { status: 404 },
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  const parsed = updateFolderSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Nombre de carpeta inválido." },
      { status: 400 },
    );
  }

  try {
    const { id } = await params;
    const folder = await updateSupabaseFolder({
      supabase,
      folderId: id,
      organizationId: context.organizationId,
      name: parsed.data.name,
    });

    return NextResponse.json({ folder });
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error ? caught.message : "Carpeta no encontrada.",
      },
      { status: 404 },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  try {
    const { id } = await params;
    await deleteSupabaseFolder({
      supabase,
      folderId: id,
      organizationId: context.organizationId,
    });

    return NextResponse.json({ ok: true });
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error ? caught.message : "Carpeta no encontrada.",
      },
      { status: 404 },
    );
  }
}
