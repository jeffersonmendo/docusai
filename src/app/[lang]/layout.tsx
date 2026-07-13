import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { DocusQueryProvider } from "@/components/docusai/query-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { TranslationsProvider } from "@/components/translation-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import initTranslations from "@/i18n";
import i18nConfig, { isSupportedLocale } from "@/i18n-config";

const namespaces = ["common"];

type Props = {
  params: Promise<{ lang: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const { t } = await initTranslations(lang, namespaces);

  return {
    title: "DocusAI",
    description: t(
      "Escanea, organiza, comparte y conversa con documentos usando IA.",
    ),
  };
}

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
    { media: "(prefers-color-scheme: dark)", color: "black" },
  ],
};

export function generateStaticParams() {
  return i18nConfig.locales.map((lang) => ({ lang }));
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}>) {
  const { lang } = await params;

  if (!isSupportedLocale(lang)) {
    notFound();
  }

  const { resources } = await initTranslations(lang, namespaces);

  return (
    <TranslationsProvider
      locale={lang}
      namespaces={namespaces}
      resources={resources}
    >
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        disableTransitionOnChange
        enableSystem
        storageKey="docusai-theme"
      >
        <DocusQueryProvider>
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </DocusQueryProvider>
      </ThemeProvider>
    </TranslationsProvider>
  );
}
