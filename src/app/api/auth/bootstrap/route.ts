import { NextResponse } from "next/server";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const nonEmptyDefault = (fallback: string) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() ? value : fallback),
    z.string().min(1),
  );

const bootstrapSchema = z.object({
  fullName: nonEmptyDefault("Usuario DocusAI"),
  organizationName: nonEmptyDefault("Mi organización"),
});

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "mi-organizacion";

export async function POST(request: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Supabase no está configurado completamente." },
      { status: 503 },
    );
  }

  const parsed = bootstrapSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    return NextResponse.json(
      { error: "Debes iniciar sesión antes de crear la organización." },
      { status: 401 },
    );
  }

  const userId = claimsData.claims.sub;

  await admin.from("profiles").upsert({
    id: userId,
    full_name: parsed.data.fullName,
  });

  const { data: existingMembership } = await admin
    .from("organization_members")
    .select("organization_id, organizations(id, name, slug, plan)")
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (existingMembership?.organizations) {
    return NextResponse.json({
      organization: existingMembership.organizations,
      alreadyExists: true,
    });
  }

  const { data: ownedOrganization } = await admin
    .from("organizations")
    .select("id, name, slug, plan")
    .eq("owner_id", userId)
    .limit(1)
    .maybeSingle();

  if (ownedOrganization) {
    const { error: memberError } = await admin
      .from("organization_members")
      .upsert({
        organization_id: ownedOrganization.id,
        user_id: userId,
        role: "owner",
        status: "active",
      });

    if (memberError) {
      return NextResponse.json({ error: memberError.message }, { status: 400 });
    }

    return NextResponse.json({
      organization: ownedOrganization,
      repairedMembership: true,
    });
  }

  const baseSlug = slugify(parsed.data.organizationName);
  const slug = `${baseSlug}-${userId.slice(0, 8)}`;

  const { data: organization, error: organizationError } = await admin
    .from("organizations")
    .insert({
      name: parsed.data.organizationName,
      slug,
      owner_id: userId,
    })
    .select("id, name, slug, plan")
    .single();

  if (organizationError) {
    return NextResponse.json(
      { error: organizationError.message },
      { status: 400 },
    );
  }

  const { error: memberError } = await admin
    .from("organization_members")
    .insert({
      organization_id: organization.id,
      user_id: userId,
      role: "owner",
      status: "active",
    });

  if (memberError) {
    return NextResponse.json({ error: memberError.message }, { status: 400 });
  }

  return NextResponse.json({ organization });
}
