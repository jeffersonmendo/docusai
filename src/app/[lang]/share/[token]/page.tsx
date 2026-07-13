import Image from "next/image";
import { DocumentFileCover } from "@/components/docusai/document-file-cover";
import {
  IconDownload,
  IconMail,
  IconShieldCheck,
  IconShieldLock,
} from "@/components/icons/reicon";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import initTranslations from "@/i18n";
import { mapDocument } from "@/lib/docusai/supabase-store";
import { createAdminClient } from "@/lib/supabase/admin";

function readSearchValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function normalizeEmail(value: string | undefined) {
  return value?.trim().toLowerCase() || null;
}

function documentExtension(fileType: string) {
  const extensions: Record<string, string> = {
    pdf: "PDF",
    word: "DOCX",
    excel: "XLSX",
    powerpoint: "PPTX",
    text: "TXT",
    markdown: "MD",
    csv: "CSV",
    rtf: "RTF",
    image: "IMG",
  };

  return extensions[fileType] || fileType.toUpperCase();
}

export default async function SharedDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; token: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { lang, token } = await params;
  const { t } = await initTranslations(lang, ["common"]);
  const query = searchParams ? await searchParams : {};
  const providedEmail = normalizeEmail(readSearchValue(query.email));
  const emailQuery = providedEmail
    ? `?email=${encodeURIComponent(providedEmail)}`
    : "";
  const supabase = createAdminClient();
  const { data: link } = supabase
    ? await supabase
        .from("shared_links")
        .select("*, documents(*)")
        .eq("token", token)
        .eq("is_active", true)
        .maybeSingle()
    : { data: null };

  const isExpired = Boolean(
    link?.expires_at && new Date(link.expires_at) < new Date(),
  );
  const requiresEmail = link?.access_mode === "specific_email";
  const allowedEmail = normalizeEmail(link?.allowed_email || undefined);
  const hasProvidedEmail = Boolean(providedEmail);
  const isEmailAuthorized =
    !requiresEmail || Boolean(allowedEmail && providedEmail === allowedEmail);
  const shouldShowEmailGate =
    Boolean(link) && requiresEmail && (!hasProvidedEmail || !isEmailAuthorized);
  const canViewDocument = Boolean(
    link?.documents && !isExpired && !shouldShowEmailGate,
  );
  const document = canViewDocument ? mapDocument(link.documents) : null;
  const coverUrl = `/api/share/${token}/cover${emailQuery}`;
  const downloadUrl = `/api/share/${token}/download${emailQuery}`;
  const canDownload = Boolean(
    document?.allowDownload && link?.allow_download && !isExpired,
  );

  return (
    <main className="min-h-screen bg-background p-4 md:p-8">
      <section className="mx-auto flex max-w-3xl flex-col gap-8">
        {!link || isExpired ? (
          <Alert variant="destructive">
            <IconShieldCheck />
            <AlertTitle>
              {!link ? t("Enlace no encontrado") : t("Enlace expirado")}
            </AlertTitle>
            <AlertDescription>
              {t("Este enlace no está disponible.")}
            </AlertDescription>
          </Alert>
        ) : null}

        {shouldShowEmailGate ? (
          <section className="mx-auto flex w-full max-w-md flex-col gap-6 py-12">
            <div className="flex flex-col gap-2 text-center">
              <IconShieldLock className="mx-auto" />
              <h1 className="font-semibold text-xl">
                {t("Acceso restringido por correo")}
              </h1>
              <p className="text-muted-foreground text-sm">
                {t(
                  "Este enlace no es abierto. Para ver el documento debes escribir el correo autorizado por quien lo compartió.",
                )}
              </p>
            </div>
            <form className="flex flex-col gap-4" method="get">
              <FieldGroup>
                <Field
                  data-invalid={
                    hasProvidedEmail && !isEmailAuthorized ? true : undefined
                  }
                >
                  <FieldLabel htmlFor="share-email">{t("Correo")}</FieldLabel>
                  <Input
                    aria-invalid={
                      hasProvidedEmail && !isEmailAuthorized ? true : undefined
                    }
                    autoComplete="email"
                    defaultValue={providedEmail || ""}
                    id="share-email"
                    name="email"
                    placeholder={t("persona@empresa.com")}
                    type="email"
                  />
                  <FieldDescription>
                    {hasProvidedEmail && !isEmailAuthorized
                      ? t(
                          "Ese correo no tiene permiso para este enlace. Revisa que esté escrito exactamente como fue autorizado.",
                        )
                      : t(
                          "Usaremos este correo solo para validar el permiso del enlace.",
                        )}
                  </FieldDescription>
                </Field>
              </FieldGroup>
              <div>
                <Button className="w-full" type="submit">
                  <IconMail data-icon="inline-start" />
                  {t("Verificar acceso")}
                </Button>
              </div>
            </form>
          </section>
        ) : null}

        {document ? (
          <article className="flex flex-col gap-8">
            <div className="flex h-64 items-center justify-center overflow-hidden rounded-xl">
              {document.thumbnailPath ? (
                <Image
                  alt={document.title}
                  className="max-h-56 w-auto object-contain"
                  height={1600}
                  src={coverUrl}
                  unoptimized
                  width={1200}
                />
              ) : (
                <div className="size-56">
                  <DocumentFileCover document={document} size="large" />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-6">
              <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-semibold text-2xl">{document.title}</h1>
                    <Badge variant="outline">
                      {documentExtension(document.fileType)}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground text-sm">
                    {document.description || document.aiSummary}
                  </p>
                </div>
                {canDownload ? (
                  <Button
                    nativeButton={false}
                    render={
                      <a href={downloadUrl}>
                        <IconDownload data-icon="inline-start" />
                        {t("Descargar")}
                      </a>
                    }
                  />
                ) : null}
              </header>

              <Separator />

              <section className="flex flex-col gap-4">
                <h2 className="font-medium">{t("Información")}</h2>
                <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">{t("Categoría")}</dt>
                    <dd>{document.category}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("Páginas")}</dt>
                    <dd>{document.pages}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("Acceso")}</dt>
                    <dd>
                      {requiresEmail
                        ? t("Correo específico")
                        : t("Cualquiera con el enlace")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("Descarga")}</dt>
                    <dd>{canDownload ? t("Permitida") : t("No permitida")}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">{t("Expira")}</dt>
                    <dd>
                      {link?.expires_at
                        ? new Intl.DateTimeFormat(lang, {
                            dateStyle: "long",
                            timeStyle: "short",
                          }).format(new Date(link.expires_at))
                        : t("No disponible")}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          </article>
        ) : null}
      </section>
    </main>
  );
}
