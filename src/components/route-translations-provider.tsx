import { TranslationsProvider } from "@/components/translation-provider";
import initTranslations from "@/i18n";

export default async function RouteTranslationsProvider({
  children,
  lang,
  namespaces,
}: {
  children: React.ReactNode;
  lang: string;
  namespaces: string[];
}) {
  const { resources } = await initTranslations(lang, namespaces);

  return (
    <TranslationsProvider
      locale={lang}
      namespaces={namespaces}
      resources={resources}
    >
      {children}
    </TranslationsProvider>
  );
}
