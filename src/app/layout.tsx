import { GeistSans } from "geist/font/sans";
import { cookies, headers } from "next/headers";
import { localeCookie, normalizeLocale } from "@/i18n-config";
import "./globals.css";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const headersList = await headers();
  const locale = normalizeLocale(
    cookieStore.get(localeCookie)?.value ||
      headersList.get("accept-language") ||
      undefined,
  );

  return (
    <html
      className={`${GeistSans.variable} ${GeistSans.className} h-full antialiased`}
      dir="ltr"
      lang={locale}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
