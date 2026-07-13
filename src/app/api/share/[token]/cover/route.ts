import { NextResponse } from "next/server";

import {
  getSharedCoverStorageSource,
  getSharedLinkAccess,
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

  const source = getSharedCoverStorageSource(access.link.documents);

  if (!source) {
    return NextResponse.json(
      { error: "Portada no disponible." },
      { status: 404 },
    );
  }

  const supabase = createAdminClient();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase secret key no está configurada." },
      { status: 503 },
    );
  }

  const { data: cover, error } = await supabase.storage
    .from(source.bucket)
    .download(source.path);

  if (error || !cover) {
    return NextResponse.json(
      { error: error?.message || "Portada no encontrada." },
      { status: 404 },
    );
  }

  return new Response(cover, {
    headers: {
      "Cache-Control": "private, max-age=300",
      "Content-Type": cover.type || "image/jpeg",
    },
  });
}
