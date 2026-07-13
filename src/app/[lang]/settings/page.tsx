import { redirect } from "next/navigation";

import { getAuthenticatedOrganizationSlug } from "@/lib/supabase/guards";

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const organizationSlug = await getAuthenticatedOrganizationSlug();

  redirect(
    organizationSlug
      ? `/${lang}/${organizationSlug}/settings`
      : `/${lang}/login`,
  );
}
