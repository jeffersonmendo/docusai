import { redirect } from "next/navigation";

import { createClient } from "./server";

function prefixedPath(pathname: string, prefix = "") {
  if (!prefix) {
    return pathname;
  }

  return pathname === "/" ? prefix : `${prefix}${pathname}`;
}

export async function requireAuthenticatedPage(redirectPrefix = "") {
  const supabase = await createClient();

  if (!supabase) {
    redirect(prefixedPath("/login", redirectPrefix));
  }

  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) {
    redirect(prefixedPath("/login", redirectPrefix));
  }

  return data.claims;
}

export async function redirectAuthenticatedUser(redirectPrefix = "") {
  const organizationSlug = await getAuthenticatedOrganizationSlug();

  if (organizationSlug) {
    redirect(prefixedPath(`/${organizationSlug}`, redirectPrefix));
  }
}

export async function getAuthenticatedOrganizationSlug() {
  const supabase = await createClient();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) {
    return null;
  }

  const { data: membership } = await supabase
    .from("organization_members")
    .select("organizations(slug)")
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  const organization = membership?.organizations as
    | { slug?: string | null }
    | { slug?: string | null }[]
    | null
    | undefined;

  if (Array.isArray(organization)) {
    return organization[0]?.slug || null;
  }

  return organization?.slug || null;
}
