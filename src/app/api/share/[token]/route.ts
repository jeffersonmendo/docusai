import { NextResponse } from "next/server";

import { getSharedLinkAccess } from "@/lib/docusai/shared-link-access";
import { mapDocument } from "@/lib/docusai/supabase-store";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const access = await getSharedLinkAccess({
    request,
    token,
    select: "*, documents(*)",
  });

  if (!access.ok) {
    return access.response;
  }

  const supabase = createAdminClient();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase secret key no está configurada." },
      { status: 503 },
    );
  }

  await supabase
    .from("shared_links")
    .update({ view_count: (access.link.view_count || 0) + 1 })
    .eq("id", access.link.id);

  return NextResponse.json({
    document: mapDocument(access.link.documents as never),
    link: access.link,
  });
}
