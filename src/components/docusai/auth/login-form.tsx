"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  IconArrowRight,
  IconMail,
  IconUserPlus,
} from "@/components/icons/reicon";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { Locale } from "@/i18n-config";
import { withLocalePathname } from "@/lib/locale-path";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ mode }: { mode: "login" | "signup" }) {
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const supabase = createClient();
  const params = useParams<{ lang?: string }>();
  const { t } = useTranslation("common");
  const [organizationName, setOrganizationName] = useState(() =>
    t("Mi organización"),
  );
  const currentLocale: Locale = params.lang === "en" ? "en" : "es";

  const bootstrapOrganization = async () => {
    const response = await fetch("/api/auth/bootstrap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, organizationName }),
    });

    const data = (await response.json()) as {
      error?: string;
      organization?: { slug?: string };
    };

    if (!response.ok) {
      throw new Error(data.error || t("No pude crear la organización."));
    }

    toast.success(t("Organización lista."));

    return data.organization?.slug || null;
  };

  const submit = () => {
    if (!supabase) {
      toast.error(t("Supabase no está configurado todavía."));
      return;
    }

    startTransition(async () => {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              organization_name: organizationName,
            },
          },
        });

        if (error) {
          toast.error(error.message);
          return;
        }

        if (data.session) {
          const organizationSlug = await bootstrapOrganization();
          toast.success(t("Cuenta creada. Redirigiendo..."));
          window.location.href = organizationSlug
            ? withLocalePathname(currentLocale, `/${organizationSlug}`)
            : withLocalePathname(currentLocale, "/");
          return;
        }

        toast.success(
          t("Cuenta creada. Revisa tu email para confirmar el acceso."),
        );
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      const organizationSlug = await bootstrapOrganization();
      toast.success(t("Sesión iniciada."));
      window.location.href = organizationSlug
        ? withLocalePathname(currentLocale, `/${organizationSlug}`)
        : withLocalePathname(currentLocale, "/");
    });
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          {mode === "signup" ? t("Crear cuenta") : t("Entrar")}
        </CardTitle>
        <CardDescription>
          {mode === "signup"
            ? t(
                "Crea tu usuario y primera organización para guardar documentos.",
              )
            : t("Accede a tu organización documental.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!supabase ? (
          <Alert>
            <IconMail />
            <AlertTitle>{t("Falta configurar Supabase")}</AlertTitle>
            <AlertDescription>
              {t(
                "La pantalla está lista, pero necesita variables de entorno para autenticar usuarios.",
              )}
            </AlertDescription>
          </Alert>
        ) : null}

        <FieldGroup>
          {mode === "signup" ? (
            <>
              <Field>
                <FieldLabel htmlFor="full-name">{t("Nombre")}</FieldLabel>
                <Input
                  id="full-name"
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder={t("Jefferson López")}
                  value={fullName}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="organization-name">
                  {t("Organización")}
                </FieldLabel>
                <Input
                  id="organization-name"
                  onChange={(event) => setOrganizationName(event.target.value)}
                  value={organizationName}
                />
                <FieldDescription>
                  {t("Este será tu primer workspace independiente.")}
                </FieldDescription>
              </Field>
            </>
          ) : null}

          <Field>
            <FieldLabel htmlFor="email">{t("Email")}</FieldLabel>
            <Input
              autoComplete="email"
              id="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t("tu@email.com")}
              type="email"
              value={email}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">{t("Contraseña")}</FieldLabel>
            <Input
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              id="password"
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              value={password}
            />
          </Field>
        </FieldGroup>

        <Button disabled={isPending || !email || !password} onClick={submit}>
          {isPending ? (
            <Spinner />
          ) : mode === "signup" ? (
            <IconUserPlus data-icon="inline-start" />
          ) : (
            <IconArrowRight data-icon="inline-start" />
          )}
          {mode === "signup" ? t("Crear cuenta") : t("Entrar")}
        </Button>
        <Button
          nativeButton={false}
          render={
            <Link
              href={withLocalePathname(
                currentLocale,
                mode === "signup" ? "/login" : "/register",
              )}
            />
          }
          variant="ghost"
        >
          {mode === "signup" ? t("Ya tengo cuenta") : t("Crear una cuenta")}
        </Button>
      </CardContent>
    </Card>
  );
}
