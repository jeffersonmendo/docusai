"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { IconCopy, IconShare } from "@/components/icons/reicon";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function orgHeaders(orgSlug?: string): HeadersInit {
  const headers = new Headers({ "Content-Type": "application/json" });

  if (orgSlug) {
    headers.set("x-docusai-org-slug", orgSlug);
  }

  return headers;
}

type DocumentShareDialogProps = {
  document: DocusDocumentRecord;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  orgSlug?: string;
};

export function DocumentShareDialog({
  document,
  onOpenChange,
  open,
  orgSlug,
}: DocumentShareDialogProps) {
  const { t } = useTranslation("common");
  const [expiresInDays, setExpiresInDays] = useState("30");
  const [allowDownload, setAllowDownload] = useState("true");
  const [accessMode, setAccessMode] = useState("anyone_with_link");
  const [allowedEmail, setAllowedEmail] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const [createdShareUrl, setCreatedShareUrl] = useState<string | null>(null);
  const requiresSpecificEmail = accessMode === "specific_email";
  const isAllowedEmailInvalid =
    requiresSpecificEmail && allowedEmail.trim().length > 0
      ? !isValidEmail(allowedEmail)
      : false;
  const canCreateShareLink =
    !isSharing &&
    (!requiresSpecificEmail ||
      (allowedEmail.trim().length > 0 && !isAllowedEmailInvalid));

  const closeDialog = () => {
    setCreatedShareUrl(null);
    onOpenChange(false);
  };

  const createAndCopyShareLink = async () => {
    setIsSharing(true);

    try {
      if (createdShareUrl) {
        await navigator.clipboard.writeText(createdShareUrl);
        toast.success(t("Enlace copiado."));
        closeDialog();
        return;
      }

      const response = await fetch(`/api/documents/${document.id}/share`, {
        method: "POST",
        headers: orgHeaders(orgSlug),
        body: JSON.stringify({
          expiresInDays: Number(expiresInDays),
          allowDownload: allowDownload === "true",
          accessMode,
          allowedEmail,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        url?: string;
      } | null;

      if (!response.ok || !data?.url) {
        throw new Error(data?.error || "No pude crear el enlace.");
      }

      const absoluteUrl = `${window.location.origin}${data.url}`;
      setCreatedShareUrl(absoluteUrl);
      await navigator.clipboard.writeText(absoluteUrl);
      toast.success(t("Enlace creado y copiado."));
      closeDialog();
    } catch (error) {
      toast.error(
        error instanceof Error ? t(error.message) : t("No pude compartir."),
      );
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);

        if (!nextOpen) {
          setCreatedShareUrl(null);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Compartir documento")}</DialogTitle>
          <DialogDescription>
            {t("Crea un enlace para documento", { title: document.title })}
          </DialogDescription>
        </DialogHeader>

        <FieldGroup>
          <Field>
            <FieldLabel>{t("Expira en")}</FieldLabel>
            <NativeSelect
              className="w-full"
              value={expiresInDays}
              onChange={(event) => {
                setExpiresInDays(event.target.value);
                setCreatedShareUrl(null);
              }}
            >
              <NativeSelectOption value="1">{t("1 día")}</NativeSelectOption>
              <NativeSelectOption value="7">{t("7 días")}</NativeSelectOption>
              <NativeSelectOption value="30">{t("30 días")}</NativeSelectOption>
              <NativeSelectOption value="90">{t("90 días")}</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel>{t("Permiso")}</FieldLabel>
            <NativeSelect
              className="w-full"
              value={allowDownload}
              onChange={(event) => {
                setAllowDownload(event.target.value);
                setCreatedShareUrl(null);
              }}
            >
              <NativeSelectOption value="true">
                {t("Puede ver y descargar")}
              </NativeSelectOption>
              <NativeSelectOption value="false">
                {t("Solo lectura")}
              </NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel>{t("Quién puede verlo")}</FieldLabel>
            <NativeSelect
              className="w-full"
              value={accessMode}
              onChange={(event) => {
                setAccessMode(event.target.value);
                setCreatedShareUrl(null);
              }}
            >
              <NativeSelectOption value="anyone_with_link">
                {t("Cualquiera con el enlace")}
              </NativeSelectOption>
              <NativeSelectOption value="specific_email">
                {t("Solo un correo específico")}
              </NativeSelectOption>
            </NativeSelect>
          </Field>
          {requiresSpecificEmail ? (
            <Field data-invalid={isAllowedEmailInvalid || undefined}>
              <FieldLabel>{t("Correo autorizado")}</FieldLabel>
              <Input
                aria-invalid={isAllowedEmailInvalid || undefined}
                type="email"
                value={allowedEmail}
                onChange={(event) => {
                  setAllowedEmail(event.target.value);
                  setCreatedShareUrl(null);
                }}
                placeholder={t("persona@empresa.com")}
              />
              {isAllowedEmailInvalid ? (
                <FieldError>{t("Escribe un correo válido.")}</FieldError>
              ) : null}
            </Field>
          ) : null}
        </FieldGroup>

        <DialogFooter>
          <Button onClick={closeDialog} type="button" variant="outline">
            {t("Cancelar")}
          </Button>
          <Button
            disabled={!canCreateShareLink}
            onClick={createAndCopyShareLink}
            type="button"
          >
            {isSharing ? (
              <Spinner />
            ) : createdShareUrl ? (
              <IconCopy data-icon="inline-start" />
            ) : (
              <IconShare data-icon="inline-start" />
            )}
            {createdShareUrl ? t("Copiar enlace") : t("Crear y copiar enlace")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
