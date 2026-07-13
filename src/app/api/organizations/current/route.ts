import { NextResponse } from "next/server";
import { z } from "zod";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createAdminClient } from "@/lib/supabase/admin";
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

  if (!context?.userId) {
    return NextResponse.json(
      { error: "Debes iniciar sesión." },
      { status: 401 },
    );
  }

  if (!context.organizationId) {
    return NextResponse.json(
      { error: "Debes crear una organización." },
      { status: 409 },
    );
  }

  const { data: organization, error } = await supabase
    .from("organizations")
    .select(
      "id, name, slug, plan, logo_url, description, public_profile_enabled",
    )
    .eq("id", context.organizationId)
    .single();

  if (error || !organization) {
    return NextResponse.json(
      { error: error?.message || "Organización no encontrada." },
      { status: 404 },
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

const updateOrganizationSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(48)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  description: z.string().trim().max(500).optional(),
  publicProfileEnabled: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Supabase no está configurado completamente." },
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

  const parsed = updateOrganizationSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Datos de organización inválidos. El username debe tener 3 a 48 caracteres y usar solo letras minúsculas, números o guiones.",
      },
      { status: 400 },
    );
  }

  const update: {
    name?: string;
    slug?: string;
    description?: string;
    public_profile_enabled?: boolean;
  } = {};

  if (typeof parsed.data.name === "string") {
    update.name = parsed.data.name;
  }

  if (typeof parsed.data.slug === "string") {
    const { data: existingOrganization, error: existingOrganizationError } =
      await admin
        .from("organizations")
        .select("id")
        .eq("slug", parsed.data.slug)
        .neq("id", context.organizationId)
        .maybeSingle();

    if (existingOrganizationError) {
      return NextResponse.json(
        { error: existingOrganizationError.message },
        { status: 400 },
      );
    }

    if (existingOrganization) {
      return NextResponse.json(
        { error: "Ese username de organización ya está en uso." },
        { status: 409 },
      );
    }

    update.slug = parsed.data.slug;
  }

  if (typeof parsed.data.description === "string") {
    update.description = parsed.data.description;
  }

  if (typeof parsed.data.publicProfileEnabled === "boolean") {
    update.public_profile_enabled = parsed.data.publicProfileEnabled;
  }

  const { data: organization, error } = await admin
    .from("organizations")
    .update(update)
    .eq("id", context.organizationId)
    .select(
      "id, name, slug, plan, logo_url, description, public_profile_enabled",
    )
    .single();

  if (error || !organization) {
    return NextResponse.json(
      { error: error?.message || "No pude actualizar la organización." },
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
