import { NextResponse } from "next/server";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  listSupabaseSidebarChatSessions,
  listSupabaseSidebarFavoriteDocuments,
  listSupabaseSidebarRecentDocuments,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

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

  if (!context?.userId) {
    return {
      error: NextResponse.json(
        { error: "Debes iniciar sesión." },
        { status: 401 },
      ),
      supabase: null,
      context: null,
    };
  }

  if (!context.organizationId) {
    return {
      error: NextResponse.json(
        { error: "Debes crear una organización." },
        { status: 409 },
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
    const [recentChats, recentDocuments, favoriteDocuments] = await Promise.all(
      [
        listSupabaseSidebarChatSessions({
          supabase,
          organizationId: context.organizationId,
        }),
        listSupabaseSidebarRecentDocuments({
          supabase,
          organizationId: context.organizationId,
        }),
        listSupabaseSidebarFavoriteDocuments({
          supabase,
          organizationId: context.organizationId,
        }),
      ],
    );

    return NextResponse.json({
      recentChats,
      recentDocuments,
      favoriteDocuments,
    });
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error
            ? caught.message
            : "No pude cargar el sidebar.",
      },
      { status: 500 },
    );
  }
}
