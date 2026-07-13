import { NextResponse } from "next/server";
import { z } from "zod";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type MembershipOrganization = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  logo_url: string | null;
};

type MembershipRow = {
  organization_id: string;
  organizations: MembershipOrganization | MembershipOrganization[] | null;
};

const createOrganizationSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "organizacion";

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

  const { data, error } = await supabase
    .from("organization_members")
    .select("organization_id, organizations(id, name, slug, plan, logo_url)")
    .eq("user_id", context.userId)
    .eq("status", "active")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const organizations = ((data || []) as MembershipRow[])
    .map((membership) => {
      const organization = Array.isArray(membership.organizations)
        ? membership.organizations[0]
        : membership.organizations;

      if (!organization) {
        return null;
      }

      return {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
        logoUrl: organization.logo_url,
        isCurrent: organization.id === context.organizationId,
      };
    })
    .filter((organization): organization is NonNullable<typeof organization> =>
      Boolean(organization),
    );

  return NextResponse.json({ organizations });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Supabase no está configurado completamente." },
      { status: 503 },
    );
  }

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    return NextResponse.json(
      { error: "Debes iniciar sesión." },
      { status: 401 },
    );
  }

  const parsed = createOrganizationSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Nombre de organización inválido." },
      { status: 400 },
    );
  }

  const userId = claimsData.claims.sub;
  const baseSlug = slugify(parsed.data.name);
  const slug = `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`;
  const { data: organization, error: organizationError } = await admin
    .from("organizations")
    .insert({
      name: parsed.data.name,
      slug,
      owner_id: userId,
    })
    .select("id, name, slug, plan, logo_url")
    .single();

  if (organizationError || !organization) {
    return NextResponse.json(
      { error: organizationError?.message || "No pude crear la organización." },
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

  return NextResponse.json(
    {
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
        logoUrl: organization.logo_url,
        isCurrent: true,
      },
    },
    { status: 201 },
  );
}
