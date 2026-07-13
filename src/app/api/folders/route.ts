import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeDocumentPageRequest } from "@/lib/docusai/document-pagination";

import {
  createSupabaseFolder,
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  listSupabaseFolders,
  listSupabaseFoldersPage,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

const createFolderSchema = z.object({
  name: z.string().trim().min(1).max(80),
  parentId: z.string().uuid().nullable().optional(),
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

export async function GET(request: Request) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  try {
    const { searchParams } = new URL(request.url);

    if (searchParams.has("offset") || searchParams.has("limit")) {
      const page = normalizeDocumentPageRequest(
        searchParams.get("offset"),
        searchParams.get("limit"),
      );

      return NextResponse.json(
        await listSupabaseFoldersPage({
          supabase,
          organizationId: context.organizationId,
          ...page,
        }),
      );
    }

    return NextResponse.json({
      folders: await listSupabaseFolders({
        supabase,
        organizationId: context.organizationId,
      }),
    });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Error Supabase" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  const parsed = createFolderSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Nombre de carpeta inválido." },
      { status: 400 },
    );
  }

  try {
    const folder = await createSupabaseFolder({
      supabase,
      organizationId: context.organizationId,
      userId: context.userId,
      name: parsed.data.name,
      parentId: parsed.data.parentId || null,
    });

    return NextResponse.json({ folder }, { status: 201 });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Error Supabase" },
      { status: 500 },
    );
  }
}
