import { NextResponse } from "next/server";
import { z } from "zod";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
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

  const [{ data: userData }, { data: profile }] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("profiles")
      .select("full_name, avatar_url")
      .eq("id", context.userId)
      .maybeSingle(),
  ]);

  const email = userData.user?.email || "";
  const fullName =
    typeof profile?.full_name === "string" && profile.full_name.trim()
      ? profile.full_name
      : email || "Tu cuenta";

  return NextResponse.json({
    account: {
      id: context.userId,
      email,
      fullName,
      avatarUrl:
        typeof profile?.avatar_url === "string" ? profile.avatar_url : null,
    },
  });
}

const updateAccountSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
});

export async function PATCH(request: Request) {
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

  const parsed = updateAccountSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Nombre de cuenta inválido." },
      { status: 400 },
    );
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .upsert({
      id: context.userId,
      full_name: parsed.data.fullName,
    })
    .select("full_name, avatar_url")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data: userData } = await supabase.auth.getUser();

  return NextResponse.json({
    account: {
      id: context.userId,
      email: userData.user?.email || "",
      fullName: profile.full_name || parsed.data.fullName,
      avatarUrl:
        typeof profile.avatar_url === "string" ? profile.avatar_url : null,
    },
  });
}
