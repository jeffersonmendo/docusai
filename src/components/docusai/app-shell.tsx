"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  createContext,
  type FormEvent,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  IconCamera,
  IconChevronDown,
  IconDeviceDesktop,
  IconFileContent,
  IconFileDescription,
  IconFileDescriptionFilled,
  IconLogout,
  IconMessageCircle,
  IconMessageCircleFilled,
  IconMessageReport,
  IconMoon,
  IconPhoto,
  IconPlus,
  IconSearchFilled,
  IconSelector,
  IconSettings,
  IconSun,
} from "@/components/icons/reicon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { buildDocumentDownloadFileName } from "@/lib/docusai/document-download-name";
import type {
  DocusDocumentRecord,
  DocusSidebarChatSession,
  DocusSidebarFavoriteDocument,
  DocusSidebarRecentDocument,
} from "@/lib/docusai/schemas";
import { withLocalePathname } from "@/lib/locale-path";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { AccountAvatar } from "./account-avatar";
import { DocumentFileCover } from "./document-file-cover";
import { DocumentUploadDrawer } from "./document-upload-drawer";
import { LanguageMenuItems } from "./language-switcher";

type AppShellProps = {
  children: React.ReactNode;
  orgSlug: string;
};

type AppSidebarContextValue = {
  setWorkspaceSidebarContent: (content: React.ReactNode) => void;
};

const AppSidebarContext = createContext<AppSidebarContextValue | null>(null);
type DocusaiDocumentActionEvent =
  | "docusai:scan"
  | "docusai:upload-image"
  | "docusai:upload-pdf";

export function useAppSidebar() {
  const context = useContext(AppSidebarContext);

  if (!context) {
    throw new Error("useAppSidebar must be used within AppShell.");
  }

  return context;
}

type SidebarData = {
  recentChats: DocusSidebarChatSession[];
  recentDocuments: DocusSidebarRecentDocument[];
  favoriteDocuments: DocusSidebarFavoriteDocument[];
};

type AccountData = {
  account: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
  };
};

type OrganizationsData = {
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    plan: string;
    logoUrl: string | null;
    isCurrent: boolean;
  }>;
};

function orgHeaders(orgSlug: string) {
  return { "x-docusai-org-slug": orgSlug };
}

async function fetchSidebarData(orgSlug: string): Promise<SidebarData> {
  const response = await fetch("/api/sidebar", {
    headers: orgHeaders(orgSlug),
  });

  if (!response.ok) {
    throw new Error("No pude cargar el sidebar.");
  }

  return response.json() as Promise<SidebarData>;
}

async function fetchAccountData(orgSlug: string): Promise<AccountData> {
  const response = await fetch("/api/account/current", {
    headers: orgHeaders(orgSlug),
  });

  if (!response.ok) {
    throw new Error("No pude cargar la cuenta.");
  }

  return response.json() as Promise<AccountData>;
}

async function fetchOrganizationsData(
  orgSlug: string,
): Promise<OrganizationsData> {
  const response = await fetch("/api/organizations", {
    headers: orgHeaders(orgSlug),
  });

  if (!response.ok) {
    throw new Error("No pude cargar los workspaces.");
  }

  return response.json() as Promise<OrganizationsData>;
}

async function createOrganization(input: { name: string; orgSlug: string }) {
  const response = await fetch("/api/organizations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...orgHeaders(input.orgSlug),
    },
    body: JSON.stringify({ name: input.name }),
  });
  const data = (await response.json().catch(() => null)) as {
    organization?: { id: string; name: string; slug: string; plan: string };
    error?: string;
  } | null;

  if (!response.ok || !data?.organization) {
    throw new Error(data?.error || "No pude crear el workspace.");
  }

  return data.organization;
}

async function submitAppFeedback(input: {
  message: string;
  orgSlug: string;
  pagePath: string;
  rating: string;
}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...orgHeaders(input.orgSlug),
      },
      body: JSON.stringify({
        message: input.message,
        pagePath: input.pagePath,
        rating: input.rating,
      }),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => null)) as {
      feedback?: { submitted: boolean };
      error?: string;
    } | null;

    if (!response.ok || !data?.feedback?.submitted) {
      throw new Error(data?.error || "No pude enviar el feedback.");
    }

    return data.feedback;
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === "AbortError") {
      throw new Error("El envío tardó demasiado. Inténtalo otra vez.");
    }

    throw caught;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function getInitials(value: string, fallback = "DC") {
  const words = value.trim().split(/\s+/).filter(Boolean);

  if (!words.length) {
    return fallback;
  }

  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }

  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function sidebarDocumentDisplayName(document: {
  fileType: DocusSidebarFavoriteDocument["fileType"];
  title: string;
  category?: string | null;
  detectedDate?: string | null;
}) {
  const fileName = buildDocumentDownloadFileName({
    title: document.title,
    fileType: document.fileType,
    category: document.category,
    detectedDate: document.detectedDate,
  });
  const maxLength = 34;

  if (fileName.length <= maxLength) {
    return fileName;
  }

  const extensionStart = fileName.lastIndexOf(".");
  const dotExtension =
    extensionStart === -1 ? "" : fileName.slice(extensionStart);
  const baseName =
    extensionStart === -1 ? fileName : fileName.slice(0, extensionStart);
  const availableBaseLength = Math.max(8, maxLength - dotExtension.length - 3);
  const startLength = Math.ceil(availableBaseLength * 0.58);
  const endLength = Math.max(3, availableBaseLength - startLength);

  return `${baseName.slice(0, startLength)}...${baseName.slice(
    -endLength,
  )}${dotExtension}`;
}

function sidebarProcessingProgress(document: DocusSidebarRecentDocument) {
  const progress: Partial<
    Record<NonNullable<DocusSidebarRecentDocument["processingStage"]>, number>
  > = {
    uploaded: 10,
    text_extracting: 25,
    ocr_running: 40,
    thumbnail_created: 50,
    text_extracted: 55,
    metadata_generating: 65,
    metadata_generated: 75,
    embeddings_generating: 85,
    embeddings_generated: 92,
    folder_assigning: 96,
    folder_assigned: 98,
    ready: 100,
    failed: 100,
  };

  return document.status === "uploading"
    ? 5
    : progress[document.processingStage || "uploaded"] || 20;
}

function SidebarDocumentFallbackIcon({
  document,
}: {
  document: {
    fileType: DocusSidebarFavoriteDocument["fileType"];
    title: string;
  };
}) {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center overflow-visible">
      <DocumentFileCover
        className="size-5"
        document={
          {
            id: "sidebar-fallback",
            organizationId: "sidebar",
            folderId: null,
            uploadedBy: "sidebar",
            title: document.title,
            description: "",
            category: "",
            tags: [],
            status: "ready",
            visibility: "organization",
            fileType: document.fileType,
            originalFilePath: "",
            processedFilePath: null,
            thumbnailPath: null,
            fileSizeBytes: null,
            extractedText: "",
            aiSummary: "",
            aiContext: null,
            detectedDate: null,
            allowDownload: true,
            isFavorite: false,
            createdAt: "",
            updatedAt: "",
            pages: 1,
            processingError: null,
          } satisfies DocusDocumentRecord
        }
        size="sidebar"
        variant="tinted"
      />
    </span>
  );
}

const feedbackRatingItems = [
  { icon: "😠", label: "Muy mal", value: "1" },
  { icon: "🙁", label: "Mal", value: "2" },
  { icon: "😐", label: "Neutral", value: "3" },
  { icon: "🙂", label: "Bien", value: "4" },
  { icon: "😀", label: "Excelente", value: "5" },
] as const;

const navigation = [
  {
    href: "",
    label: "Chat",
    icon: IconMessageCircleFilled,
    key: "chat",
    badge: undefined,
  },
  {
    href: "/documents",
    label: "Documentos",
    icon: IconFileDescriptionFilled,
    key: "documents",
    badge: undefined,
  },
] as const;

export function AppShell({ children, orgSlug }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { i18n, t } = useTranslation("common");
  const currentLocale = i18n.language === "en" ? "en" : "es";
  const { setTheme, theme } = useTheme();
  const supabase = createClient();
  const orgHref = withLocalePathname(currentLocale, `/${orgSlug}`);
  const feedbackRatingId = useId();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isCreateOrganizationOpen, setIsCreateOrganizationOpen] =
    useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackRating, setFeedbackRating] = useState("3");
  const [organizationName, setOrganizationName] = useState("");
  const [workspaceSidebarContent, setWorkspaceSidebarContent] =
    useState<React.ReactNode>(null);
  const [organization, setOrganization] = useState({
    name: t("Organización"),
    plan: "—",
    slug: orgSlug,
    logoUrl: null as string | null,
  });
  const closeMobileSidebar = () => {
    window.dispatchEvent(new Event("docusai:close-mobile-sidebar"));
  };
  const navigateFromSidebar = (href: string) => {
    closeMobileSidebar();
    router.push(href);
  };
  const startNewChatFromShell = () => {
    closeMobileSidebar();
    window.dispatchEvent(new Event("docusai:new-chat"));
  };
  const navigateToNewChat = () => {
    startNewChatFromShell();
    router.push(orgHref);
  };
  const runSidebarDocumentAction = (eventName: DocusaiDocumentActionEvent) => {
    closeMobileSidebar();
    runDocumentAction(eventName);
  };
  const sidebarContextValue = useMemo(
    () => ({ setWorkspaceSidebarContent }),
    [],
  );

  useEffect(() => {
    async function loadOrganization() {
      const response = await fetch("/api/organizations/current", {
        headers: orgHeaders(orgSlug),
      });

      if (!response.ok) {
        return;
      }

      const data = (await response.json()) as {
        organization?: {
          logoUrl: string | null;
          name: string;
          plan: string;
          slug: string;
        };
      };

      if (data.organization) {
        setOrganization(data.organization);
      }
    }

    loadOrganization();
    window.addEventListener("docusai:organization-refresh", loadOrganization);

    return () => {
      window.removeEventListener(
        "docusai:organization-refresh",
        loadOrganization,
      );
    };
  }, [orgSlug]);

  const { data: sidebarData } = useQuery({
    queryKey: ["docusai", "sidebar", orgSlug],
    queryFn: () => fetchSidebarData(orgSlug),
    refetchInterval: (query) =>
      query.state.data?.recentDocuments.some(
        (document) =>
          document.status === "uploading" || document.status === "processing",
      )
        ? 2000
        : false,
  });
  const { data: accountData } = useQuery({
    queryKey: ["docusai", "account"],
    queryFn: () => fetchAccountData(orgSlug),
  });
  const { data: organizationsData } = useQuery({
    queryKey: ["docusai", "organizations", orgSlug],
    queryFn: () => fetchOrganizationsData(orgSlug),
  });
  const createOrganizationMutation = useMutation({
    mutationFn: createOrganization,
    onSuccess: (newOrganization) => {
      toast.success(t("Workspace creado."));
      setOrganizationName("");
      setIsCreateOrganizationOpen(false);
      queryClient.invalidateQueries({ queryKey: ["docusai", "organizations"] });
      router.push(
        withLocalePathname(currentLocale, `/${newOrganization.slug}`),
      );
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? t(caught.message)
          : t("No pude crear el workspace."),
      );
    },
  });
  const feedbackMutation = useMutation({
    mutationFn: submitAppFeedback,
    onSuccess: () => {
      toast.success(t("Gracias por tu feedback."));
      setFeedbackMessage("");
      setFeedbackRating("3");
      setIsFeedbackOpen(false);
    },
    onError: (caught) => {
      toast.error(
        caught instanceof Error
          ? t(caught.message)
          : t("No pude enviar el feedback."),
      );
    },
  });
  useEffect(() => {
    const refreshSidebar = () => {
      queryClient.invalidateQueries({
        queryKey: ["docusai", "sidebar", orgSlug],
      });
    };

    window.addEventListener("docusai:sidebar-refresh", refreshSidebar);

    return () => {
      window.removeEventListener("docusai:sidebar-refresh", refreshSidebar);
    };
  }, [orgSlug, queryClient]);

  const favoriteDocuments = sidebarData?.favoriteDocuments || [];
  const recentDocuments = sidebarData?.recentDocuments || [];
  const recentChatSessions = sidebarData?.recentChats || [];
  const organizations = organizationsData?.organizations || [];
  const account = accountData?.account;
  const accountName = account?.fullName || t("Tu cuenta");
  const organizationInitials = getInitials(organization.name, "OR");
  const organizationLogoSrc = organization.logoUrl
    ? `/api/organizations/logo?orgSlug=${orgSlug}&v=${encodeURIComponent(
        organization.logoUrl,
      )}`
    : null;
  const isDocumentsWorkspaceRoute = pathname.startsWith(`${orgHref}/documents`);
  const isChatWorkspaceRoute =
    pathname === orgHref ||
    (!isDocumentsWorkspaceRoute && !pathname.startsWith(`${orgHref}/settings`));
  const shouldLockWorkspaceScroll =
    isChatWorkspaceRoute || isDocumentsWorkspaceRoute;

  const runDocumentAction = (eventName: DocusaiDocumentActionEvent) => {
    window.dispatchEvent(new Event(eventName));
  };

  const submitOrganization = () => {
    const name = organizationName.trim();

    if (!name) {
      toast.error(t("Escribe un nombre para el workspace."));
      return;
    }

    createOrganizationMutation.mutate({ name, orgSlug });
  };

  const submitFeedback = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = feedbackMessage.trim();

    if (!message) {
      toast.error(t("Escribe tu feedback antes de enviarlo."));
      return;
    }

    feedbackMutation.mutate({
      message,
      orgSlug,
      pagePath: pathname,
      rating: feedbackRating,
    });
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }

    window.location.href = withLocalePathname(currentLocale, "/login");
  };

  const runCommand = (command: () => void) => {
    setIsCommandOpen(false);
    command();
  };

  return (
    <SidebarProvider
      className="h-svh overflow-hidden"
      style={
        {
          "--sidebar-width": "20rem",
        } as React.CSSProperties
      }
    >
      <CommandDialog
        description={t("Busca acciones rápidas y navegación de DocusAI.")}
        onOpenChange={setIsCommandOpen}
        open={isCommandOpen}
        title={t("Buscar en DocusAI")}
      >
        <Command>
          <CommandInput placeholder={t("Buscar acción...")} />
          <CommandList>
            <CommandEmpty>{t("No encontré acciones.")}</CommandEmpty>
            <CommandGroup heading={t("Navegación")}>
              <CommandItem onSelect={() => runCommand(navigateToNewChat)}>
                <IconMessageCircle />
                {t("Chat")}
                <CommandShortcut>⌘H</CommandShortcut>
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  runCommand(() => router.push(`${orgHref}/documents`))
                }
              >
                <IconFileDescription />
                {t("Documentos")}
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  runCommand(() => router.push(`${orgHref}/settings`))
                }
              >
                <IconSettings />
                {t("Ajustes")}
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={t("Documentos")}>
              <CommandItem
                onSelect={() =>
                  runCommand(() => runDocumentAction("docusai:scan"))
                }
              >
                <IconCamera />
                {t("Escanear")}
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  runCommand(() => runDocumentAction("docusai:upload-image"))
                }
              >
                <IconPhoto />
                {t("Subir foto")}
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  runCommand(() => runDocumentAction("docusai:upload-pdf"))
                }
              >
                <IconFileContent />
                {t("Subir archivo")}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <SidebarMenuButton
                      className="data-[state=open]:text-sidebar-accent-foreground"
                      size="lg"
                    >
                      <div className="flex aspect-square size-8 items-center justify-center rounded-lg text-sidebar-primary-foreground">
                        <Avatar className="rounded-lg! border-none bg-transparent">
                          {organizationLogoSrc ? (
                            <AvatarImage
                              alt={organization.name}
                              src={organizationLogoSrc}
                            />
                          ) : null}
                          <AvatarFallback className="border-0 bg-transparent">
                            {organizationInitials}
                          </AvatarFallback>
                        </Avatar>
                      </div>
                      <div className="grid flex-1 text-left text-sm leading-tight">
                        <span className="truncate font-medium">
                          {organization.name}
                        </span>
                        <span className="truncate text-xs">
                          {t("Workspace personal")}
                        </span>
                      </div>
                      <IconSelector className="ml-auto" />
                    </SidebarMenuButton>
                  }
                />
                <DropdownMenuContent
                  align="start"
                  className="w-72"
                  side="right"
                >
                  <DropdownMenuGroup>
                    {organizations.length ? (
                      organizations.map((item) => (
                        <DropdownMenuItem
                          key={item.id}
                          onClick={() =>
                            navigateFromSidebar(
                              withLocalePathname(
                                currentLocale,
                                `/${item.slug}`,
                              ),
                            )
                          }
                        >
                          <Item className="border-0 p-0" size="xs">
                            <ItemMedia variant="default">
                              <Avatar size="sm">
                                {item.logoUrl ? (
                                  <AvatarImage
                                    alt={item.name}
                                    src={`/api/organizations/logo?orgSlug=${item.slug}&v=${encodeURIComponent(item.logoUrl)}`}
                                  />
                                ) : null}
                                <AvatarFallback>
                                  {getInitials(item.name, "OR")}
                                </AvatarFallback>
                              </Avatar>
                            </ItemMedia>
                            <ItemContent>
                              <ItemTitle>{item.name}</ItemTitle>
                              <span className="truncate text-muted-foreground text-xs">
                                /{item.slug}
                              </span>
                            </ItemContent>
                            <ItemActions>
                              {item.isCurrent ? (
                                <span className="text-muted-foreground text-xs">
                                  {t("Actual")}
                                </span>
                              ) : null}
                            </ItemActions>
                          </Item>
                        </DropdownMenuItem>
                      ))
                    ) : (
                      <DropdownMenuItem disabled>
                        <Avatar size="sm">
                          {organizationLogoSrc ? (
                            <AvatarImage
                              alt={organization.name}
                              src={organizationLogoSrc}
                            />
                          ) : null}
                          <AvatarFallback>
                            {organizationInitials}
                          </AvatarFallback>
                        </Avatar>
                        {organization.name}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      onClick={() => {
                        closeMobileSidebar();
                        setIsCreateOrganizationOpen(true);
                      }}
                    >
                      <IconPlus />
                      {t("Crear workspace")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
          <Dialog onOpenChange={setIsFeedbackOpen} open={isFeedbackOpen}>
            <DialogContent>
              <form className="flex flex-col gap-4" onSubmit={submitFeedback}>
                <DialogHeader>
                  <DialogTitle>{t("Enviar feedback")}</DialogTitle>
                  <DialogDescription>
                    {t(
                      "Cuéntanos qué funciona, qué te molesta o qué mejorarías en DocusAI.",
                    )}
                  </DialogDescription>
                </DialogHeader>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="app-feedback">
                      {t("Tu feedback")}
                    </FieldLabel>
                    <Textarea
                      autoFocus
                      id="app-feedback"
                      maxLength={2000}
                      minLength={3}
                      onChange={(event) =>
                        setFeedbackMessage(event.target.value)
                      }
                      placeholder={t("Ej: Me gustaría poder...")}
                      required
                      rows={5}
                      value={feedbackMessage}
                    />
                    <FieldDescription>
                      {t(
                        "Máximo 2000 caracteres. También guardamos la pantalla actual para entender mejor el contexto.",
                      )}
                    </FieldDescription>
                  </Field>
                  <FieldSet>
                    <FieldLegend>{t("¿Cómo te fue?")}</FieldLegend>
                    <div className="flex gap-2">
                      {feedbackRatingItems.map((item) => {
                        const ratingItemId = `${feedbackRatingId}-${item.value}`;

                        return (
                          <label
                            className="relative size-10 cursor-pointer rounded-full border border-input bg-background shadow-xs outline-none transition-[background-color,color,box-shadow,border-color] has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary has-checked:ring-[3px] has-checked:ring-primary/20 has-focus-visible:border-ring has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
                            htmlFor={ratingItemId}
                            key={item.value}
                            title={t(item.label)}
                          >
                            <input
                              checked={feedbackRating === item.value}
                              className="sr-only"
                              id={ratingItemId}
                              name="app-feedback-rating"
                              onChange={() => setFeedbackRating(item.value)}
                              type="radio"
                              value={item.value}
                            />
                            <span
                              aria-hidden="true"
                              className="absolute top-1/2 left-1/2 block -translate-x-1/2 -translate-y-1/2 text-[20px] leading-none"
                            >
                              {item.icon}
                            </span>
                            <span className="sr-only">{t(item.label)}</span>
                          </label>
                        );
                      })}
                    </div>
                  </FieldSet>
                </FieldGroup>
                <DialogFooter>
                  <Button disabled={feedbackMutation.isPending} type="submit">
                    {feedbackMutation.isPending ? (
                      <Spinner data-icon="inline-start" />
                    ) : null}
                    {t("Enviar feedback")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog
            onOpenChange={setIsCreateOrganizationOpen}
            open={isCreateOrganizationOpen}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("Crear workspace")}</DialogTitle>
                <DialogDescription>
                  {t(
                    "Crea un espacio separado para organizar documentos y chats.",
                  )}
                </DialogDescription>
              </DialogHeader>
              <Input
                autoFocus
                onChange={(event) => setOrganizationName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    submitOrganization();
                  }
                }}
                placeholder={t("Nombre del workspace")}
                value={organizationName}
              />
              <DialogFooter>
                <Button
                  disabled={createOrganizationMutation.isPending}
                  onClick={submitOrganization}
                >
                  {t("Crear workspace")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </SidebarHeader>

        <SidebarContent>
          <div className="px-2 pb-2 group-data-[collapsible=icon]:hidden">
            <ButtonGroup className="w-full">
              <Button
                className="flex-1"
                nativeButton={false}
                onClick={startNewChatFromShell}
                render={<Link href={orgHref} />}
                variant="outline"
              >
                {t("Nuevo chat")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button size="icon-lg" variant="outline" />}
                >
                  <IconChevronDown />
                  <span className="sr-only">{t("Acciones de documento")}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      onClick={() => runSidebarDocumentAction("docusai:scan")}
                    >
                      <IconCamera />
                      {t("Escanear")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        runSidebarDocumentAction("docusai:upload-pdf")
                      }
                    >
                      <IconFileContent />
                      {t("Subir archivo")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        runSidebarDocumentAction("docusai:upload-image")
                      }
                    >
                      <IconPhoto />
                      {t("Subir imagen")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </ButtonGroup>
          </div>

          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => {
                      closeMobileSidebar();
                      setIsCommandOpen(true);
                    }}
                    tooltip={t("Buscar")}
                  >
                    <IconSearchFilled />
                    <span>{t("Buscar")}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {navigation.map((item) => {
                  const Icon = item.icon;
                  const href = `${orgHref}${item.href}`;
                  const isActive =
                    item.key === "chat"
                      ? pathname === href
                      : pathname === href || pathname.startsWith(`${href}/`);

                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton
                        isActive={isActive}
                        tooltip={t(item.label)}
                        onClick={() => {
                          if (item.key === "chat") {
                            startNewChatFromShell();
                            return;
                          }

                          closeMobileSidebar();
                        }}
                        render={<Link href={href} />}
                      >
                        <Icon />
                        <span>{t(item.label)}</span>
                      </SidebarMenuButton>
                      {item.badge ? (
                        <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                      ) : null}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <Collapsible
            defaultOpen={recentDocuments.length > 0}
            key={`recent-documents-${recentDocuments.length > 0}`}
            className="group/collapsible group-data-[collapsible=icon]:hidden"
          >
            <SidebarGroup>
              <SidebarGroupLabel
                render={
                  <CollapsibleTrigger className="w-full cursor-pointer" />
                }
              >
                {t("Documentos recientes")}
                <IconChevronDown className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-180" />
              </SidebarGroupLabel>
              <CollapsibleContent>
                <SidebarGroupContent>
                  {recentDocuments.length ? (
                    <SidebarMenu>
                      {recentDocuments.slice(0, 5).map((document) => {
                        const isProcessing =
                          document.status === "uploading" ||
                          document.status === "processing";
                        const progress = isProcessing
                          ? sidebarProcessingProgress(document)
                          : 0;

                        return (
                          <SidebarMenuItem key={document.id}>
                            <SidebarMenuButton
                              className={cn(
                                "relative gap-1 overflow-hidden",
                                isProcessing && "bg-sidebar-accent/40",
                              )}
                              onClick={() => {
                                navigateFromSidebar(
                                  isProcessing
                                    ? `${orgHref}/documents`
                                    : `${orgHref}/documents/${document.folderId || "root"}/${document.id}`,
                                );
                              }}
                              tooltip={sidebarDocumentDisplayName(document)}
                            >
                              {isProcessing ? (
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-y-0 left-0 bg-primary/15 transition-[width] duration-500"
                                  style={{ width: `${progress}%` }}
                                />
                              ) : null}
                              {isProcessing ? (
                                <Spinner className="z-10 size-4 shrink-0" />
                              ) : (
                                <SidebarDocumentFallbackIcon
                                  document={document}
                                />
                              )}
                              <span className="z-10 min-w-0 flex-1 truncate">
                                {sidebarDocumentDisplayName(document)}
                              </span>
                              {isProcessing ? (
                                <span className="z-10 ml-auto shrink-0 text-muted-foreground text-xs tabular-nums">
                                  {progress}%
                                </span>
                              ) : null}
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  ) : (
                    <div className="mx-2 flex min-h-20 items-center justify-center rounded-lg border border-dashed p-3 text-center text-muted-foreground text-xs group-data-[collapsible=icon]:hidden">
                      {t("Cuando subas documentos, aparecerán aquí.")}
                    </div>
                  )}
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>

          <Collapsible
            defaultOpen={favoriteDocuments.length > 0}
            key={`favorite-documents-${favoriteDocuments.length > 0}`}
            className="group/collapsible group-data-[collapsible=icon]:hidden"
          >
            <SidebarGroup>
              <SidebarGroupLabel
                render={
                  <CollapsibleTrigger className="w-full cursor-pointer" />
                }
              >
                {t("Documentos favoritos")}
                <IconChevronDown className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-180" />
              </SidebarGroupLabel>
              <CollapsibleContent>
                <SidebarGroupContent>
                  {favoriteDocuments.length ? (
                    <SidebarMenu>
                      {favoriteDocuments.map((document) => {
                        return (
                          <SidebarMenuItem key={document.id}>
                            <SidebarMenuButton
                              className="gap-1"
                              onClick={() =>
                                navigateFromSidebar(
                                  `${orgHref}/documents/${document.folderId || "root"}/${document.id}`,
                                )
                              }
                              tooltip={sidebarDocumentDisplayName(document)}
                            >
                              <SidebarDocumentFallbackIcon
                                document={document}
                              />
                              <span>
                                {sidebarDocumentDisplayName(document)}
                              </span>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  ) : (
                    <div className="mx-2 flex min-h-20 items-center justify-center rounded-lg border border-dashed p-3 text-center text-muted-foreground text-xs group-data-[collapsible=icon]:hidden">
                      {t("No tienes documentos favoritos todavía.")}
                    </div>
                  )}
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>

          <Collapsible
            defaultOpen={recentChatSessions.length > 0}
            key={`recent-chats-${recentChatSessions.length > 0}`}
            className="group/collapsible group-data-[collapsible=icon]:hidden"
          >
            <SidebarGroup>
              <SidebarGroupLabel
                render={
                  <CollapsibleTrigger className="w-full cursor-pointer" />
                }
              >
                {t("Chats recientes")}
                <IconChevronDown className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-180" />
              </SidebarGroupLabel>
              <CollapsibleContent>
                <SidebarGroupContent>
                  {recentChatSessions.length ? (
                    <SidebarMenu>
                      {recentChatSessions.map((chatSession) => (
                        <SidebarMenuItem key={chatSession.id}>
                          <SidebarMenuButton
                            isActive={
                              pathname === `${orgHref}/${chatSession.id}`
                            }
                            onClick={() =>
                              navigateFromSidebar(
                                `${orgHref}/${chatSession.id}`,
                              )
                            }
                            tooltip={
                              chatSession.title || t("Nueva conversación")
                            }
                          >
                            <span>
                              {chatSession.title || t("Nueva conversación")}
                            </span>
                          </SidebarMenuButton>
                          <SidebarMenuBadge>
                            {chatSession.documentsCount}
                          </SidebarMenuBadge>
                        </SidebarMenuItem>
                      ))}
                    </SidebarMenu>
                  ) : (
                    <div className="mx-2 flex min-h-20 items-center justify-center rounded-lg border border-dashed p-3 text-center text-muted-foreground text-xs group-data-[collapsible=icon]:hidden">
                      {t("No tienes chats recientes todavía.")}
                    </div>
                  )}
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>

          {workspaceSidebarContent}
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <SidebarMenuButton
                      className="[&_[data-slot=account-avatar]_svg]:size-full [&_[data-slot=account-avatar]_svg]:shrink-0"
                      size="lg"
                      tooltip={accountName}
                    />
                  }
                >
                  <AccountAvatar
                    avatarUrl={account?.avatarUrl}
                    name={accountName}
                    size={28}
                  />
                  <span className="truncate">{accountName}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top" className="w-72">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>
                      <div className="flex items-center gap-2">
                        <AccountAvatar
                          avatarUrl={account?.avatarUrl}
                          name={accountName}
                          size={28}
                        />
                        <div className="flex min-w-0 flex-col gap-1">
                          <span className="truncate text-foreground">
                            {accountName}
                          </span>
                          <span className="truncate">
                            {account?.email || organization.plan}
                          </span>
                        </div>
                      </div>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      onClick={() =>
                        navigateFromSidebar(`${orgHref}/documents`)
                      }
                    >
                      <IconFileDescription />
                      {t("Documentos")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => navigateFromSidebar(`${orgHref}/settings`)}
                    >
                      <IconSettings />
                      {t("Configuraciones")}
                    </DropdownMenuItem>
                    <LanguageMenuItems />
                  </DropdownMenuGroup>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t("Tema")}</DropdownMenuLabel>
                    <div className="px-2 py-1">
                      <Tabs value={theme || "system"} onValueChange={setTheme}>
                        <TabsList className="grid w-full grid-cols-3">
                          <TabsTrigger value="light">
                            <IconSun data-icon="inline-start" />
                            {t("Claro")}
                          </TabsTrigger>
                          <TabsTrigger value="dark">
                            <IconMoon data-icon="inline-start" />
                            {t("Oscuro")}
                          </TabsTrigger>
                          <TabsTrigger value="system">
                            <IconDeviceDesktop data-icon="inline-start" />
                            {t("Auto")}
                          </TabsTrigger>
                        </TabsList>
                      </Tabs>
                    </div>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => setIsFeedbackOpen(true)}>
                      <IconMessageReport />
                      {t("Feedback")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={signOut} variant="destructive">
                      <IconLogout />
                      {t("Cerrar sesión")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset
        className={cn(
          "h-svh min-w-0 overflow-x-hidden overscroll-contain",
          shouldLockWorkspaceScroll ? "overflow-hidden" : "overflow-y-auto",
        )}
      >
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-3">
          <SidebarTrigger />
          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button className="md:hidden" type="button" />}
              >
                {t("Agregar documento")}
                <IconChevronDown data-icon="inline-end" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40 md:hidden">
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() => runDocumentAction("docusai:scan")}
                  >
                    <IconCamera />
                    {t("Escanear")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => runDocumentAction("docusai:upload-image")}
                  >
                    <IconPhoto />
                    {t("Subir foto")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => runDocumentAction("docusai:upload-pdf")}
                  >
                    <IconFileContent />
                    {t("Subir archivo")}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="hidden items-center gap-2 md:flex">
              <Button
                onClick={() => runDocumentAction("docusai:scan")}
                type="button"
                variant="outline"
              >
                <IconCamera data-icon="inline-start" />
                {t("Escanear")}
              </Button>
              <Button
                onClick={() => runDocumentAction("docusai:upload-image")}
                type="button"
                variant="outline"
              >
                <IconPhoto data-icon="inline-start" />
                {t("Subir foto")}
              </Button>
              <Button
                onClick={() => runDocumentAction("docusai:upload-pdf")}
                type="button"
                variant="outline"
              >
                <IconFileContent data-icon="inline-start" />
                {t("Subir archivo")}
              </Button>
            </div>
          </div>
        </header>
        <AppSidebarContext.Provider value={sidebarContextValue}>
          {children}
          <DocumentUploadDrawer orgSlug={orgSlug} />
        </AppSidebarContext.Provider>
      </SidebarInset>
    </SidebarProvider>
  );
}
