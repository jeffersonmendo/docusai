import { NextResponse } from "next/server";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const allowedLogoTypes = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["image/svg+xml", "svg"],
]);

async function getContext(request: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  if (!supabase || !admin) {
    return {
      admin: null,
      context: null,
      error: NextResponse.json(
        { error: "Supabase no está configurado completamente." },
        { status: 503 },
      ),
    };
  }

  const context = await getCurrentUserAndOrganization(supabase, {
    organizationSlug: getOrganizationSlugFromRequest(request),
  });

  if (!context?.organizationId || !context.userId) {
    return {
      admin: null,
      context: null,
      error: NextResponse.json(
        { error: "Debes iniciar sesión." },
        { status: 401 },
      ),
    };
  }

  return { admin, context, error: null };
}

export async function GET(request: Request) {
  const { admin, context, error } = await getContext(request);

  if (error) {
    return error;
  }

  const { data: organization, error: organizationError } = await admin
    .from("organizations")
    .select("logo_url")
    .eq("id", context.organizationId)
    .single();

  if (organizationError || !organization?.logo_url) {
    return NextResponse.json({ error: "Logo no encontrado." }, { status: 404 });
  }

  const { data: file, error: downloadError } = await admin.storage
    .from("organization-assets")
    .download(organization.logo_url);

  if (downloadError || !file) {
    return NextResponse.json(
      { error: downloadError?.message || "Archivo no encontrado." },
      { status: 404 },
    );
  }

  return new Response(file, {
    headers: {
      "Cache-Control": "private, max-age=60",
      "Content-Type": file.type || "image/png",
    },
  });
}

export async function POST(request: Request) {
  const { admin, context, error } = await getContext(request);

  if (error) {
    return error;
  }

  const formData = await request.formData();
  const file = formData.get("logo");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Selecciona un logo válido." },
      { status: 400 },
    );
  }

  const extension = allowedLogoTypes.get(file.type);

  if (!extension) {
    return NextResponse.json(
      { error: "El logo debe ser PNG, JPG, WEBP o SVG." },
      { status: 400 },
    );
  }

  if (file.size > 2 * 1024 * 1024) {
    return NextResponse.json(
      { error: "El logo no puede pesar más de 2 MB." },
      { status: 400 },
    );
  }

  const path = `${context.organizationId}/logo-${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await admin.storage
    .from("organization-assets")
    .upload(path, file, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  const { data: organization, error: updateError } = await admin
    .from("organizations")
    .update({ logo_url: path })
    .eq("id", context.organizationId)
    .select(
      "id, name, slug, plan, logo_url, description, public_profile_enabled",
    )
    .single();

  if (updateError || !organization) {
    return NextResponse.json(
      { error: updateError?.message || "No pude guardar el logo." },
      { status: 400 },
    );
  }

  return NextResponse.json({
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      plan: organization.plan,
      logoUrl: organization.logo_url,
      description: organization.description || "",
      publicProfileEnabled: organization.public_profile_enabled,
    },
  });
}
