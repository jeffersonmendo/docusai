"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  IconDeviceFloppy,
  IconMail,
  IconPhotoUp,
  IconUser,
} from "@/components/icons/reicon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Cropper,
  CropperCropArea,
  CropperDescription,
  CropperImage,
} from "@/components/ui/cropper";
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
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/i18n-config";
import { withLocalePathname } from "@/lib/locale-path";

type Area = { x: number; y: number; width: number; height: number };

function orgHeaders(orgSlug: string) {
  return { "x-docusai-org-slug": orgSlug };
}

function getInitials(value: string, fallback = "OR") {
  const words = value.trim().split(/\s+/).filter(Boolean);

  if (!words.length) {
    return fallback;
  }

  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }

  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

type OrganizationData = {
  organization: {
    id: string;
    name: string;
    slug: string;
    plan: string;
    logoUrl: string | null;
    description: string;
    publicProfileEnabled: boolean;
  };
};

type AccountData = {
  account: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
  };
};

async function fetchOrganization(orgSlug: string): Promise<OrganizationData> {
  const response = await fetch("/api/organizations/current", {
    headers: orgHeaders(orgSlug),
  });

  if (!response.ok) {
    throw new Error("No pude cargar la organización.");
  }

  return response.json() as Promise<OrganizationData>;
}

async function fetchAccount(orgSlug: string): Promise<AccountData> {
  const response = await fetch("/api/account/current", {
    headers: orgHeaders(orgSlug),
  });

  if (!response.ok) {
    throw new Error("No pude cargar tu cuenta.");
  }

  return response.json() as Promise<AccountData>;
}

async function updateOrganization(input: {
  description: string;
  name: string;
  orgSlug: string;
  publicProfileEnabled: boolean;
  slug: string;
}): Promise<OrganizationData> {
  const response = await fetch("/api/organizations/current", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...orgHeaders(input.orgSlug),
    },
    body: JSON.stringify({
      name: input.name,
      slug: input.slug,
      description: input.description,
      publicProfileEnabled: input.publicProfileEnabled,
    }),
  });
  const data = (await response.json().catch(() => null)) as
    | (OrganizationData & { error?: string })
    | null;

  if (!response.ok || !data?.organization) {
    throw new Error(data?.error || "No pude actualizar la organización.");
  }

  return data;
}

async function updateAccount(input: { fullName: string; orgSlug: string }) {
  const response = await fetch("/api/account/current", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...orgHeaders(input.orgSlug),
    },
    body: JSON.stringify({ fullName: input.fullName }),
  });
  const data = (await response.json().catch(() => null)) as
    | (AccountData & { error?: string })
    | null;

  if (!response.ok || !data?.account) {
    throw new Error(data?.error || "No pude actualizar tu cuenta.");
  }

  return data;
}

async function uploadOrganizationLogo(input: {
  file: File;
  orgSlug: string;
}): Promise<OrganizationData> {
  const formData = new FormData();
  formData.set("logo", input.file);

  const response = await fetch("/api/organizations/logo", {
    method: "POST",
    headers: orgHeaders(input.orgSlug),
    body: formData,
  });
  const data = (await response.json().catch(() => null)) as
    | (OrganizationData & { error?: string })
    | null;

  if (!response.ok || !data?.organization) {
    throw new Error(data?.error || "No pude subir el logo.");
  }

  return data;
}

const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", (error) => reject(error));
    image.src = url;
  });

async function getCroppedImg(
  imageSrc: string,
  pixelCrop: Area,
  outputWidth = 512,
  outputHeight = 512,
): Promise<Blob | null> {
  try {
    const image = await createImage(imageSrc);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return null;
    }

    canvas.width = outputWidth;
    canvas.height = outputHeight;

    ctx.drawImage(
      image,
      pixelCrop.x,
      pixelCrop.y,
      pixelCrop.width,
      pixelCrop.height,
      0,
      0,
      outputWidth,
      outputHeight,
    );

    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92);
    });
  } catch {
    return null;
  }
}

function normalizeOrganizationSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 48);
}

export function SettingsWorkspace({ orgSlug }: { orgSlug: string }) {
  const router = useRouter();
  const params = useParams<{ lang?: string }>();
  const { t } = useTranslation("common");
  const currentLocale: Locale = params.lang === "en" ? "en" : "es";
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [fullName, setFullName] = useState("");
  const [publicProfileEnabled, setPublicProfileEnabled] = useState(false);
  const [selectedLogoUrl, setSelectedLogoUrl] = useState<string | null>(null);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["docusai", "organization", orgSlug],
    queryFn: () => fetchOrganization(orgSlug),
  });
  const { data: accountData, isLoading: isAccountLoading } = useQuery({
    queryKey: ["docusai", "account", orgSlug],
    queryFn: () => fetchAccount(orgSlug),
  });

  const organization = data?.organization;
  const account = accountData?.account;
  const accountName = account?.fullName || t("Tu cuenta");
  const logoSrc = useMemo(() => {
    if (!organization?.logoUrl) {
      return null;
    }

    return `/api/organizations/logo?orgSlug=${orgSlug}&v=${encodeURIComponent(
      organization.logoUrl,
    )}`;
  }, [orgSlug, organization?.logoUrl]);

  useEffect(() => {
    if (!organization) {
      return;
    }

    setName(organization.name);
    setSlug(organization.slug);
    setDescription(organization.description || "");
    setPublicProfileEnabled(organization.publicProfileEnabled);
  }, [organization]);

  useEffect(() => {
    if (account?.fullName) {
      setFullName(account.fullName);
    }
  }, [account?.fullName]);

  useEffect(() => {
    const currentUrl = selectedLogoUrl;

    return () => {
      if (currentUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [selectedLogoUrl]);

  const invalidateOrganization = () => {
    queryClient.invalidateQueries({ queryKey: ["docusai", "organization"] });
    queryClient.invalidateQueries({ queryKey: ["docusai", "organizations"] });
    window.dispatchEvent(new Event("docusai:organization-refresh"));
  };

  const updateMutation = useMutation({
    mutationFn: updateOrganization,
    onSuccess: (updated) => {
      toast.success(t("Organización actualizada."));
      invalidateOrganization();
      if (updated.organization.slug !== orgSlug) {
        router.replace(
          withLocalePathname(
            currentLocale,
            `/${updated.organization.slug}/settings`,
          ),
        );
      }
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? t(caught.message)
          : t("No pude actualizar la organización."),
      );
    },
  });

  const logoMutation = useMutation({
    mutationFn: uploadOrganizationLogo,
    onSuccess: () => {
      toast.success("Logo actualizado.");
      setCroppedAreaPixels(null);
      setSelectedLogoUrl(null);
      invalidateOrganization();
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error ? caught.message : "No pude subir el logo.",
      );
    },
  });

  const accountMutation = useMutation({
    mutationFn: updateAccount,
    onSuccess: () => {
      toast.success("Cuenta actualizada.");
      queryClient.invalidateQueries({ queryKey: ["docusai", "account"] });
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? caught.message
          : "No pude actualizar tu cuenta.",
      );
    },
  });

  const handleLogoFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];

      event.target.value = "";

      if (!file) {
        return;
      }

      if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
        toast.error("Selecciona una imagen PNG, JPG o WEBP para recortar.");
        return;
      }

      if (file.size > 2 * 1024 * 1024) {
        toast.error(t("El logo no puede pesar más de 2 MB."));
        return;
      }

      setSelectedLogoUrl((currentUrl) => {
        if (currentUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(currentUrl);
        }

        return URL.createObjectURL(file);
      });
      setCroppedAreaPixels(null);
    },
    [t],
  );

  const handleUploadCroppedLogo = async () => {
    if (!selectedLogoUrl || !croppedAreaPixels) {
      return;
    }

    const croppedBlob = await getCroppedImg(selectedLogoUrl, croppedAreaPixels);

    if (!croppedBlob) {
      toast.error("No pude recortar la imagen.");
      return;
    }

    logoMutation.mutate({
      file: new File([croppedBlob], "organization-logo.jpg", {
        type: "image/jpeg",
      }),
      orgSlug,
    });
  };

  const handleSaveOrganization = () => {
    const nextSlug = normalizeOrganizationSlug(slug);

    if (nextSlug.length < 3) {
      toast.error("El username debe tener al menos 3 caracteres.");
      setSlug(nextSlug);
      return;
    }

    updateMutation.mutate({
      name: name.trim(),
      description: description.trim(),
      orgSlug,
      publicProfileEnabled,
      slug: nextSlug,
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-6">
      <section className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("Cuenta")}</CardTitle>
            <CardDescription>
              {t("Administra la información básica de tu cuenta de acceso.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field orientation="horizontal">
                <Avatar size="lg">
                  {account?.avatarUrl ? (
                    <AvatarImage alt={accountName} src={account.avatarUrl} />
                  ) : null}
                  <AvatarFallback>
                    {getInitials(accountName, "TU")}
                  </AvatarFallback>
                </Avatar>
                <FieldContent>
                  <FieldTitle>{accountName}</FieldTitle>
                  <FieldDescription>
                    {account?.email || t("Cargando cuenta...")}
                  </FieldDescription>
                </FieldContent>
              </Field>
              <Field>
                <FieldLabel htmlFor="account-full-name">
                  {t("Nombre")}
                </FieldLabel>
                <Input
                  disabled={isAccountLoading}
                  id="account-full-name"
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder={t("Tu nombre")}
                  value={fullName}
                />
                <FieldDescription>
                  {t("Este nombre se muestra en tu cuenta y en el sidebar.")}
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="account-email">{t("Email")}</FieldLabel>
                <div className="relative">
                  <IconMail className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    disabled
                    id="account-email"
                    value={account?.email || ""}
                  />
                </div>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter>
            <Button
              disabled={accountMutation.isPending || !fullName.trim()}
              onClick={() =>
                accountMutation.mutate({ fullName: fullName.trim(), orgSlug })
              }
            >
              {accountMutation.isPending ? (
                <IconUser data-icon="inline-start" />
              ) : (
                <IconDeviceFloppy data-icon="inline-start" />
              )}
              {t("Guardar cuenta")}
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("Organización")}</CardTitle>
            <CardDescription>
              {t("Configura la identidad visible de esta organización.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field orientation="horizontal">
                <Avatar size="lg">
                  {logoSrc ? (
                    <AvatarImage
                      alt={organization?.name || name}
                      src={logoSrc}
                    />
                  ) : null}
                  <AvatarFallback>{getInitials(name)}</AvatarFallback>
                </Avatar>
                <FieldContent>
                  <FieldTitle>
                    {organization?.name || t("Organización")}
                  </FieldTitle>
                  <FieldDescription>
                    {organization?.slug
                      ? `/${organization.slug}`
                      : t("Cargando organización...")}
                  </FieldDescription>
                </FieldContent>
              </Field>
              <Field>
                <FieldLabel htmlFor="org-name">{t("Nombre")}</FieldLabel>
                <Input
                  disabled={isLoading}
                  id="org-name"
                  onChange={(event) => setName(event.target.value)}
                  placeholder={t("Nombre de la organización")}
                  value={name}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="org-slug">{t("Username")}</FieldLabel>
                <Input
                  disabled={isLoading}
                  id="org-slug"
                  onBlur={() =>
                    setSlug((current) => normalizeOrganizationSlug(current))
                  }
                  onChange={(event) =>
                    setSlug(normalizeOrganizationSlug(event.target.value))
                  }
                  placeholder={t("username-de-la-org")}
                  value={slug}
                />
                <FieldDescription>
                  {t("URL pública y navegación de la organización", {
                    slug: slug || "...",
                  })}
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="org-description">
                  {t("Descripción")}
                </FieldLabel>
                <Textarea
                  disabled={isLoading}
                  id="org-description"
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={t(
                    "Describe para qué usa documentos esta organización.",
                  )}
                  value={description}
                />
                <FieldDescription>
                  {t("Máximo 500 caracteres.")}
                </FieldDescription>
              </Field>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldTitle>{t("Perfil público")}</FieldTitle>
                  <FieldDescription>
                    {t(
                      "Permite preparar una página pública de la organización cuando esté disponible.",
                    )}
                  </FieldDescription>
                </FieldContent>
                <Switch
                  checked={publicProfileEnabled}
                  onCheckedChange={setPublicProfileEnabled}
                />
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter>
            <Button
              disabled={
                updateMutation.isPending ||
                !name.trim() ||
                normalizeOrganizationSlug(slug).length < 3
              }
              onClick={handleSaveOrganization}
            >
              <IconDeviceFloppy data-icon="inline-start" />
              {t("Guardar organización")}
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("Logo")}</CardTitle>
            <CardDescription>
              {t(
                "Sube un logo para mostrarlo en el sidebar y selector de organización.",
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="org-logo">{t("Archivo")}</FieldLabel>
                <Input
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  ref={fileInputRef}
                  id="org-logo"
                  onChange={handleLogoFileChange}
                  type="file"
                />
                <FieldDescription>
                  {t(
                    "PNG, JPG o WEBP. Máximo 2 MB. Recorta la imagen antes de subirla.",
                  )}
                </FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter>
            <Button
              disabled={logoMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
              type="button"
              variant="secondary"
            >
              <IconPhotoUp data-icon="inline-start" />
              {logoMutation.isPending
                ? t("Subiendo logo")
                : t("Selecciona un archivo")}
            </Button>
          </CardFooter>
        </Card>
      </section>
      <Dialog
        open={Boolean(selectedLogoUrl)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedLogoUrl(null);
            setCroppedAreaPixels(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("Recortar logo")}</DialogTitle>
            <DialogDescription>
              {t("Ajusta el encuadre cuadrado antes de subir la imagen.")}
            </DialogDescription>
          </DialogHeader>
          {selectedLogoUrl ? (
            <div className="flex flex-col gap-4">
              <Cropper
                className="h-72"
                image={selectedLogoUrl}
                onCropChange={setCroppedAreaPixels}
              >
                <CropperDescription />
                <CropperImage />
                <CropperCropArea />
              </Cropper>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              disabled={logoMutation.isPending}
              onClick={() => {
                setSelectedLogoUrl(null);
                setCroppedAreaPixels(null);
              }}
              type="button"
              variant="outline"
            >
              {t("Cancelar")}
            </Button>
            <Button
              disabled={!croppedAreaPixels || logoMutation.isPending}
              onClick={handleUploadCroppedLogo}
              type="button"
            >
              <IconPhotoUp data-icon="inline-start" />
              {logoMutation.isPending ? t("Subiendo logo") : t("Subir logo")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
