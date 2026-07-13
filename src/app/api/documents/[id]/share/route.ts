import { NextResponse } from "next/server";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export async function POST(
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

  if (!context?.organizationId || !context.userId) {
    return NextResponse.json(
      { error: "Debes iniciar sesión." },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    expiresInDays?: number;
    allowDownload?: boolean;
    accessMode?: "anyone_with_link" | "specific_email";
    allowedEmail?: string;
  };
  const expiresInDays = Math.min(
    90,
    Math.max(1, Number(body.expiresInDays) || 30),
  );
  const accessMode =
    body.accessMode === "specific_email"
      ? "specific_email"
      : "anyone_with_link";
  const allowedEmail =
    accessMode === "specific_email" && body.allowedEmail?.trim()
      ? body.allowedEmail.trim().toLowerCase()
      : null;

  if (accessMode === "specific_email" && !allowedEmail) {
    return NextResponse.json(
      { error: "Escribe el correo que podrá ver este documento." },
      { status: 400 },
    );
  }

  if (allowedEmail && !isValidEmail(allowedEmail)) {
    return NextResponse.json(
      { error: "Escribe un correo válido para restringir el enlace." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const { data: document } = await supabase
    .from("documents")
    .select("id, organization_id, allow_download")
    .eq("id", id)
    .eq("organization_id", context.organizationId)
    .single();

  if (!document) {
    return NextResponse.json(
      { error: "Documento no encontrado." },
      { status: 404 },
    );
  }

  const { data: link, error } = await supabase
    .from("shared_links")
    .insert({
      document_id: document.id,
      organization_id: context.organizationId,
      allow_download: Boolean(body.allowDownload ?? document.allow_download),
      access_mode: accessMode,
      allowed_email: allowedEmail,
      created_by: context.userId,
      expires_at: new Date(
        Date.now() + 1000 * 60 * 60 * 24 * expiresInDays,
      ).toISOString(),
    })
    .select("token")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ token: link.token, url: `/share/${link.token}` });
}
