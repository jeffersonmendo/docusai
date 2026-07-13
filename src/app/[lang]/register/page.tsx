import { LoginForm } from "@/components/docusai/auth/login-form";
import { redirectAuthenticatedUser } from "@/lib/supabase/guards";

export default async function RegisterPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  await redirectAuthenticatedUser(`/${lang}`);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <LoginForm mode="signup" />
    </main>
  );
}
