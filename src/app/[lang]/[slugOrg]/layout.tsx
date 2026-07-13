import { AppShell } from "@/components/docusai/app-shell";
import { requireAuthenticatedPage } from "@/lib/supabase/guards";

export default async function OrganizationLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<unknown>;
}>) {
  const { lang, slugOrg } = (await params) as { lang: string; slugOrg: string };
  await requireAuthenticatedPage(`/${lang}`);

  return <AppShell orgSlug={slugOrg}>{children}</AppShell>;
}
