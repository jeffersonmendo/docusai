import Link from "next/link";
import {
  IconArrowRight,
  IconFileText,
  IconSparkles,
} from "@/components/icons/reicon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import initTranslations from "@/i18n";

export default async function LandingPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const { t } = await initTranslations(lang, ["common"]);
  const featureTitles = [
    "Chat con documentos",
    "Biblioteca por organización",
    "Acciones de compartir y descargar",
  ];

  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-8 px-4 py-16 text-center">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-2 rounded-full border px-3 py-1 text-muted-foreground text-sm">
            <IconSparkles />
            {t("IA para documentos, búsqueda y conversaciones")}
          </div>
          <h1 className="max-w-3xl font-semibold text-4xl tracking-tight md:text-6xl">
            {t("Organiza, escanea y conversa con tus documentos.")}
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            {t(
              "DocusAI convierte PDFs e imágenes en una biblioteca consultable por IA, organizada por organizaciones y preparada para compartir.",
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            nativeButton={false}
            render={<Link href={`/${lang}/login`} />}
          >
            {t("Entrar")}
            <IconArrowRight data-icon="inline-end" />
          </Button>
          <Button
            nativeButton={false}
            render={<Link href={`/${lang}/register`} />}
            variant="outline"
          >
            {t("Crear cuenta")}
          </Button>
        </div>

        <div className="grid w-full gap-4 md:grid-cols-3">
          {featureTitles.map((title) => (
            <Card key={title}>
              <CardHeader>
                <IconFileText />
                <CardTitle>{t(title)}</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-sm">
                {t(
                  "Base preparada para organizaciones, carpetas y documentos favoritos.",
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
