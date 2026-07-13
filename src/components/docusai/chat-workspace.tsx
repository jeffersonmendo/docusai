"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import {
  IconFileContent,
  IconFileDescription,
  IconFilePlus,
  IconMessageCircleCog,
  IconPhoto,
  IconPlus,
  IconSearch,
  IconSend,
} from "@/components/icons/reicon";

import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useIsMobile } from "@/hooks/use-mobile";
import type {
  DocusChatMessage,
  DocusDocumentRecord,
} from "@/lib/docusai/schemas";
import { withLocalePathname } from "@/lib/locale-path";
import { cn } from "@/lib/utils";
import {
  fetchChatBootstrap,
  fetchChatSessionMessages,
  orgHeaders,
} from "./chat-queries";
import { DocumentCard } from "./document-card";
import { DocumentPreview } from "./document-preview";

function buildDocumentsReadStatus(
  documents: DocusDocumentRecord[],
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  if (!documents.length) {
    return t(
      "No encontré documentos nuevos relacionados con texto suficiente para esta pregunta.",
    );
  }

  return t("Leí documentos en esta respuesta", {
    count: documents.length,
    documents: documents.map((document) => document.title).join(", "),
  });
}

function uniqueReferencedDocuments(input: {
  documents: DocusDocumentRecord[];
  references: DocusChatMessage["references"];
}) {
  const seen = new Set<string>();
  const referencedDocuments: DocusDocumentRecord[] = [];

  for (const reference of input.references) {
    if (seen.has(reference.documentId)) {
      continue;
    }

    const document = input.documents.find(
      (item) => item.id === reference.documentId,
    );

    if (!document) {
      continue;
    }

    seen.add(document.id);
    referencedDocuments.push(document);
  }

  return referencedDocuments;
}

function AssistantMarkdown({ content }: { content: string }) {
  return (
    <ReactMarkdown
      components={{
        a: ({ children, href }) => (
          <a
            className="underline underline-offset-2"
            href={href}
            rel="noreferrer"
            target="_blank"
          >
            {children}
          </a>
        ),
        code: ({ children }) => (
          <code className="rounded bg-muted px-1 py-0.5 text-[0.9em]">
            {children}
          </code>
        ),
        li: ({ children }) => <li className="mb-1">{children}</li>,
        ol: ({ children }) => (
          <ol className="mb-2 ml-4 list-decimal">{children}</ol>
        ),
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        pre: ({ children }) => (
          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
            {children}
          </pre>
        ),
        strong: ({ children }) => (
          <strong className="font-medium">{children}</strong>
        ),
        ul: ({ children }) => (
          <ul className="mb-2 ml-4 list-disc">{children}</ul>
        ),
      }}
      remarkPlugins={[remarkGfm]}
    >
      {content}
    </ReactMarkdown>
  );
}

function ChatSessionSkeleton({ t }: { t: (key: string) => string }) {
  return (
    <output
      aria-label={t("Cargando conversación")}
      className="flex min-h-[45svh] flex-col justify-end gap-4 px-1 py-4"
    >
      <div className="flex justify-end">
        <div className="flex w-[75%] max-w-xl flex-col items-end gap-2">
          <Skeleton className="h-10 w-full rounded-2xl" />
          <Skeleton className="h-10 w-2/3 rounded-2xl" />
        </div>
      </div>
      <div className="flex">
        <div className="flex w-[82%] max-w-2xl flex-col gap-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      </div>
      <div className="flex justify-end">
        <div className="flex w-[68%] max-w-lg flex-col items-end gap-2">
          <Skeleton className="h-10 w-full rounded-2xl" />
        </div>
      </div>
    </output>
  );
}

function RelatedDocumentsSkeleton({ t }: { t: (key: string) => string }) {
  return (
    <output
      aria-label={t("Cargando documentos del chat")}
      className="flex flex-col gap-3"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <div
          className="flex min-w-0 gap-3 rounded-lg border bg-card p-3"
          key={index.toString()}
        >
          <Skeleton className="h-[72px] w-14 shrink-0 rounded-md" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </output>
  );
}

type PendingChatSubmission = {
  assistantMessageId: string;
  createdAt: string;
  question: string;
  selectedDocumentIds: string[];
  userMessageId: string;
};

function pendingChatStorageKey(sessionId: string) {
  return `docusai:pending-chat:${sessionId}`;
}

function readPendingChatSubmission(sessionId: string) {
  try {
    const raw = window.sessionStorage.getItem(pendingChatStorageKey(sessionId));

    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as PendingChatSubmission;
  } catch {
    return null;
  }
}

function writePendingChatSubmission(
  sessionId: string,
  submission: PendingChatSubmission,
) {
  window.sessionStorage.setItem(
    pendingChatStorageKey(sessionId),
    JSON.stringify(submission),
  );
}

function clearPendingChatSubmission(sessionId: string) {
  window.sessionStorage.removeItem(pendingChatStorageKey(sessionId));
}

export function ChatWorkspace({
  initialSessionId = null,
  orgSlug,
}: {
  initialSessionId?: string | null;
  orgSlug: string;
}) {
  const questionInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { i18n, t } = useTranslation("common");
  const currentLocale = i18n.language === "en" ? "en" : "es";
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [documents, setDocuments] = useState<DocusDocumentRecord[]>([]);
  const [relatedDocuments, setRelatedDocuments] = useState<
    DocusDocumentRecord[]
  >([]);
  const [messages, setMessages] = useState<DocusChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [chatStatusText, setChatStatusText] = useState("");
  const [streamingSessionId, setStreamingSessionId] = useState<string | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();
  const [isDocumentPickerOpen, setIsDocumentPickerOpen] = useState(false);
  const [isRelatedDocumentsOpen, setIsRelatedDocumentsOpen] = useState(false);
  const isMobile = useIsMobile();
  const [documentPickerSearch, setDocumentPickerSearch] = useState("");
  const [selectedQuestionDocumentIds, setSelectedQuestionDocumentIds] =
    useState<string[]>([]);
  const { data: chatBootstrapData, isLoading: isChatBootstrapLoading } =
    useQuery({
      queryKey: ["docusai", "chat-bootstrap", orgSlug],
      queryFn: () => fetchChatBootstrap(orgSlug),
      refetchInterval: (query) =>
        query.state.data?.documents.some(
          (document) =>
            document.status === "uploading" || document.status === "processing",
        )
          ? 2000
          : false,
    });
  const { data: sessionMessagesData, isLoading: isSessionMessagesLoading } =
    useQuery({
      enabled: Boolean(initialSessionId),
      queryKey: ["docusai", "chat-session", orgSlug, initialSessionId],
      queryFn: () =>
        fetchChatSessionMessages({
          orgSlug,
          sessionId: initialSessionId || "",
        }),
    });
  const activeSession = initialSessionId
    ? chatBootstrapData?.sessions.find(
        (session) => session.id === initialSessionId,
      ) || sessionMessagesData?.sessions[0]
    : null;
  const isInitialSessionLoading =
    Boolean(initialSessionId) &&
    (isChatBootstrapLoading ||
      isSessionMessagesLoading ||
      !chatBootstrapData ||
      !sessionMessagesData);

  const streamQuestion = useCallback(
    (input: {
      assistantMessageId: string;
      documentCatalog?: DocusDocumentRecord[];
      question: string;
      selectedDocumentIds: string[];
      sessionId: string;
      userMessageId: string;
    }) => {
      setStreamingSessionId(input.sessionId);

      startTransition(async () => {
        try {
          const response = await fetch("/api/chat", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...orgHeaders(orgSlug),
            },
            body: JSON.stringify({
              sessionId: input.sessionId,
              question: input.question,
              documentIds: input.selectedDocumentIds,
            }),
          });

          if (!response.ok || !response.body) {
            const data = (await response.json().catch(() => null)) as {
              error?: string;
            } | null;
            throw new Error(data?.error || "No pude responder la pregunta.");
          }

          const serverSessionId = response.headers.get("x-docusai-session-id");
          const userMessageServerId = response.headers.get(
            "x-docusai-user-message-id",
          );
          const documentSearchMode =
            response.headers.get("x-docusai-document-search-mode") ||
            "searched";
          const relatedDocumentIds = JSON.parse(
            decodeURIComponent(
              response.headers.get("x-docusai-related-document-ids") ||
                "%5B%5D",
            ),
          ) as string[];
          const documentCatalog = input.documentCatalog || documents;

          if (serverSessionId) {
            setSessionId(serverSessionId);
          }

          const matchedDocuments = documentCatalog.filter((document) =>
            relatedDocumentIds.includes(document.id),
          );

          if (matchedDocuments.length) {
            setRelatedDocuments((current) => {
              const existingIds = new Set(
                current.map((document) => document.id),
              );
              const newDocuments = matchedDocuments.filter(
                (document) => !existingIds.has(document.id),
              );

              return [...current, ...newDocuments];
            });
            setChatStatusText(buildDocumentsReadStatus(matchedDocuments, t));
          } else if (documentSearchMode === "searched") {
            setChatStatusText(
              t(
                "No encontré documentos nuevos relacionados con texto suficiente para esta pregunta.",
              ),
            );
          } else {
            setChatStatusText("");
          }

          if (userMessageServerId || serverSessionId) {
            setMessages((current) =>
              current.map((message) => {
                if (message.id === input.userMessageId) {
                  return {
                    ...message,
                    id: userMessageServerId || message.id,
                    sessionId: serverSessionId || message.sessionId,
                  };
                }

                if (message.id === input.assistantMessageId) {
                  return {
                    ...message,
                    sessionId: serverSessionId || message.sessionId,
                  };
                }

                return message;
              }),
            );
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let streamedAnswer = "";

          while (true) {
            const { done, value } = await reader.read();

            if (done) {
              break;
            }

            streamedAnswer += decoder.decode(value, { stream: true });

            setMessages((current) =>
              current.map((message) =>
                message.id === input.assistantMessageId
                  ? { ...message, content: streamedAnswer }
                  : message,
              ),
            );
          }

          streamedAnswer += decoder.decode();

          setMessages((current) =>
            current.map((message) =>
              message.id === input.assistantMessageId
                ? {
                    ...message,
                    content:
                      streamedAnswer ||
                      t(
                        "No encontré una respuesta útil con los documentos disponibles.",
                      ),
                  }
                : message,
            ),
          );
          window.dispatchEvent(new Event("docusai:sidebar-refresh"));
        } catch (error) {
          setMessages((current) =>
            current.map((message) =>
              message.id === input.assistantMessageId
                ? {
                    ...message,
                    content:
                      error instanceof Error
                        ? t(error.message)
                        : t("No pude responder la pregunta."),
                  }
                : message,
            ),
          );
          toast.error(
            error instanceof Error
              ? t(error.message)
              : t("No pude responder la pregunta."),
          );
        } finally {
          setStreamingSessionId((current) =>
            current === input.sessionId ? null : current,
          );
        }
      });
    },
    [documents, orgSlug, t],
  );

  useEffect(() => {
    if (!chatBootstrapData) {
      return;
    }

    setDocuments(chatBootstrapData.documents);

    if (!initialSessionId) {
      setSessionId(null);
      setRelatedDocuments([]);
      setMessages([]);
      setChatStatusText("");
      return;
    }

    const pendingSubmission = readPendingChatSubmission(initialSessionId);

    if (pendingSubmission && streamingSessionId !== initialSessionId) {
      clearPendingChatSubmission(initialSessionId);

      const selectedDocuments = chatBootstrapData.documents.filter((document) =>
        pendingSubmission.selectedDocumentIds.includes(document.id),
      );
      const userMessage: DocusChatMessage = {
        id: pendingSubmission.userMessageId,
        sessionId: initialSessionId,
        organizationId: "local",
        role: "user",
        content: pendingSubmission.question,
        createdAt: pendingSubmission.createdAt,
        references: [],
      };
      const assistantMessage: DocusChatMessage = {
        id: pendingSubmission.assistantMessageId,
        sessionId: initialSessionId,
        organizationId: "local",
        role: "assistant",
        content: "",
        createdAt: pendingSubmission.createdAt,
        references: [],
      };

      setSessionId(initialSessionId);
      setMessages([userMessage, assistantMessage]);
      setSelectedQuestionDocumentIds([]);

      if (selectedDocuments.length) {
        setRelatedDocuments(selectedDocuments);
        setChatStatusText(
          t("Leyendo documentos seleccionados", {
            count: selectedDocuments.length,
          }),
        );
      } else {
        setRelatedDocuments([]);
        setChatStatusText(t("Pensando..."));
      }

      streamQuestion({
        assistantMessageId: pendingSubmission.assistantMessageId,
        documentCatalog: chatBootstrapData.documents,
        question: pendingSubmission.question,
        selectedDocumentIds: pendingSubmission.selectedDocumentIds,
        sessionId: initialSessionId,
        userMessageId: pendingSubmission.userMessageId,
      });
      return;
    }

    if (streamingSessionId === initialSessionId) {
      return;
    }

    if (!sessionMessagesData) {
      return;
    }

    setSessionId(activeSession?.id || initialSessionId);
    setRelatedDocuments(activeSession?.documents || []);
    setMessages(sessionMessagesData.messages);
  }, [
    activeSession,
    chatBootstrapData,
    initialSessionId,
    sessionMessagesData,
    streamQuestion,
    streamingSessionId,
    t,
  ]);

  const submitQuestion = () => {
    const trimmedQuestion = questionInputRef.current?.value.trim() || "";

    if (!trimmedQuestion) {
      return;
    }

    if (questionInputRef.current) {
      questionInputRef.current.value = "";
    }

    const selectedDocumentIds = selectedQuestionDocumentIds;
    const selectedDocuments = documents.filter((document) =>
      selectedDocumentIds.includes(document.id),
    );
    const localSessionId = sessionId || crypto.randomUUID();
    const userMessageId = crypto.randomUUID();
    const assistantMessageId = crypto.randomUUID();
    const now = new Date().toISOString();

    if (!initialSessionId) {
      writePendingChatSubmission(localSessionId, {
        assistantMessageId,
        createdAt: now,
        question: trimmedQuestion,
        selectedDocumentIds,
        userMessageId,
      });
      router.replace(
        withLocalePathname(currentLocale, `/${orgSlug}/${localSessionId}`),
      );
      return;
    }

    const userMessage: DocusChatMessage = {
      id: userMessageId,
      sessionId: localSessionId,
      organizationId: "local",
      role: "user",
      content: trimmedQuestion,
      createdAt: now,
      references: [],
    };
    const assistantMessage: DocusChatMessage = {
      id: assistantMessageId,
      sessionId: localSessionId,
      organizationId: "local",
      role: "assistant",
      content: "",
      createdAt: now,
      references: [],
    };

    setSessionId(localSessionId);
    setChatStatusText(
      selectedDocuments.length
        ? t("Leyendo documentos seleccionados", {
            count: selectedDocuments.length,
          })
        : t("Pensando..."),
    );
    if (selectedDocuments.length) {
      setRelatedDocuments((current) => {
        const existingIds = new Set(current.map((document) => document.id));
        return [
          ...current,
          ...selectedDocuments.filter(
            (document) => !existingIds.has(document.id),
          ),
        ];
      });
    }
    setSelectedQuestionDocumentIds([]);
    setMessages((current) => [...current, userMessage, assistantMessage]);
    streamQuestion({
      assistantMessageId,
      question: trimmedQuestion,
      selectedDocumentIds,
      sessionId: localSessionId,
      userMessageId,
    });
  };

  const explorerDocuments = relatedDocuments.filter(
    (document) =>
      !search ||
      `${document.title} ${document.description} ${document.category} ${document.tags.join(
        " ",
      )}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const selectedQuestionDocuments = documents.filter((document) =>
    selectedQuestionDocumentIds.includes(document.id),
  );
  const relatedDocumentsPanel = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-medium text-sm">{t("Documentos")}</h2>
          <p className="text-muted-foreground text-xs">
            {t("Usados en esta conversación.")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {relatedDocuments.length ? (
            <Badge variant="secondary">{relatedDocuments.length}</Badge>
          ) : null}
        </div>
      </div>
      {relatedDocuments.length ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <InputGroup>
            <InputGroupAddon>
              <IconSearch />
            </InputGroupAddon>
            <InputGroupInput
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("Buscar documentos usados")}
              value={search}
            />
          </InputGroup>
        </div>
      ) : null}
      <ScrollArea className="min-h-0 min-w-0 flex-1 pr-1">
        <div className="flex min-h-full min-w-0 flex-col gap-3 pb-2">
          {isInitialSessionLoading ? (
            <RelatedDocumentsSkeleton t={t} />
          ) : explorerDocuments.length ? (
            explorerDocuments.map((document) => (
              <DocumentCard
                compact
                document={document}
                key={document.id}
                orgSlug={orgSlug}
              />
            ))
          ) : (
            <Empty className="min-h-full border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <IconFileDescription />
                </EmptyMedia>
                <EmptyTitle>{t("Sin documentos usados")}</EmptyTitle>
                <EmptyDescription>
                  {t(
                    "Cuando la IA use documentos para responder, aparecerán aquí.",
                  )}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </ScrollArea>
    </>
  );
  const documentPickerDocuments = documents.filter((document) => {
    if (!documentPickerSearch.trim()) {
      return true;
    }

    return `${document.title} ${document.description} ${document.category} ${document.tags.join(
      " ",
    )}`
      .toLowerCase()
      .includes(documentPickerSearch.toLowerCase());
  });

  const toggleQuestionDocument = (documentId: string) => {
    setSelectedQuestionDocumentIds((current) =>
      current.includes(documentId)
        ? current.filter((item) => item !== documentId)
        : [...current, documentId],
    );
  };

  const startNewChat = useCallback(() => {
    setSessionId(null);
    setMessages([]);
    setRelatedDocuments([]);
    setChatStatusText("");
    setSelectedQuestionDocumentIds([]);
    setSearch("");
    setDocumentPickerSearch("");
    setIsDocumentPickerOpen(false);
    setIsRelatedDocumentsOpen(false);

    if (questionInputRef.current) {
      questionInputRef.current.value = "";
      questionInputRef.current.focus();
    }
  }, []);

  useEffect(() => {
    const openNewChat = () => startNewChat();

    window.addEventListener("docusai:new-chat", openNewChat);

    return () => {
      window.removeEventListener("docusai:new-chat", openNewChat);
    };
  }, [startNewChat]);

  return (
    <div className="flex h-[calc(100svh-3.5rem)] flex-col overflow-hidden overscroll-none px-4 md:px-6">
      <Drawer
        open={isDocumentPickerOpen}
        onOpenChange={setIsDocumentPickerOpen}
        showSwipeHandle={isMobile}
        swipeDirection={isMobile ? "down" : "right"}
      >
        <DrawerContent className="w-full data-[swipe-axis=x]:sm:!w-[400px] data-[swipe-axis=x]:sm:!max-w-[400px]">
          <DrawerHeader className="border-b p-6 pb-4 pr-14">
            <DrawerTitle>{t("Selecciona documentos")}</DrawerTitle>
            <DrawerDescription>
              {t(
                "La IA usará los documentos seleccionados como contexto principal para responder tu próxima pregunta.",
              )}
            </DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="flex flex-col gap-4 px-6">
            <InputGroup>
              <InputGroupAddon>
                <IconSearch />
              </InputGroupAddon>
              <InputGroupInput
                onChange={(event) =>
                  setDocumentPickerSearch(event.target.value)
                }
                placeholder={t("Buscar documentos")}
                value={documentPickerSearch}
              />
            </InputGroup>
            <div className="flex flex-col gap-2">
              {documentPickerDocuments.length ? (
                documentPickerDocuments.map((document) => {
                  const isSelected = selectedQuestionDocumentIds.includes(
                    document.id,
                  );

                  return (
                    <button
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors",
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "hover:bg-muted/60",
                      )}
                      key={document.id}
                      onClick={() => toggleQuestionDocument(document.id)}
                      type="button"
                    >
                      <span className="size-12 shrink-0 overflow-hidden rounded-md bg-muted/30">
                        <DocumentPreview
                          document={document}
                          orgSlug={orgSlug}
                          size="compact"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-sm">
                          {document.title}
                        </span>
                        <span className="block truncate text-muted-foreground text-xs">
                          {document.description || document.aiSummary}
                        </span>
                      </span>
                      <Badge variant={isSelected ? "default" : "outline"}>
                        {isSelected ? t("Seleccionado") : t("Usar")}
                      </Badge>
                    </button>
                  );
                })
              ) : (
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <IconFileDescription />
                    </EmptyMedia>
                    <EmptyTitle>{t("No encontré documentos")}</EmptyTitle>
                    <EmptyDescription>
                      {t("Sube un documento o ajusta la búsqueda.")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </div>
          </DrawerBody>
          <DrawerFooter className="border-t p-6 pt-4">
            <Button onClick={() => setIsDocumentPickerOpen(false)}>
              {t("Usar documentos seleccionados", {
                count: selectedQuestionDocumentIds.length || 0,
              })}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Drawer
        open={isRelatedDocumentsOpen}
        onOpenChange={setIsRelatedDocumentsOpen}
        showSwipeHandle={isMobile}
        swipeDirection={isMobile ? "down" : "right"}
      >
        <DrawerContent className="w-full data-[swipe-axis=x]:sm:!w-[400px] data-[swipe-axis=x]:sm:!max-w-[400px]">
          <DrawerHeader className="border-b p-6 pb-4 pr-14">
            <DrawerTitle>{t("Documentos usados")}</DrawerTitle>
            <DrawerDescription>
              {t("Documentos usados como contexto en esta conversación.")}
            </DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="flex flex-col gap-4 px-6">
            {relatedDocumentsPanel}
          </DrawerBody>
        </DrawerContent>
      </Drawer>

      <div className="-mx-4 flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 md:-mx-6 md:px-6 xl:hidden">
        <div className="min-w-0">
          <h1 className="font-medium text-sm">{t("Chat")}</h1>
          <p className="truncate text-muted-foreground text-xs">
            {relatedDocuments.length
              ? t("documentos usados", { count: relatedDocuments.length })
              : t("Sin documentos usados todavía")}
          </p>
        </div>
        <Button
          disabled={!relatedDocuments.length}
          onClick={() => setIsRelatedDocumentsOpen(true)}
          type="button"
          variant="outline"
        >
          <IconFileDescription data-icon="inline-start" />
          {t("Ver documentos")}
          {relatedDocuments.length ? (
            <Badge className="ml-1" variant="secondary">
              {relatedDocuments.length}
            </Badge>
          ) : null}
        </Button>
      </div>

      <section className="grid min-h-0 flex-1 gap-6 xl:grid-cols-[minmax(0,1.2fr)_auto_minmax(360px,0.8fr)]">
        <div className="flex min-h-0 flex-col gap-4 py-4 md:py-6">
          <div className="min-h-0 flex-1">
            <MessageScrollerProvider autoScroll>
              <MessageScroller>
                <MessageScrollerViewport>
                  <MessageScrollerContent>
                    {isInitialSessionLoading ? (
                      <ChatSessionSkeleton t={t} />
                    ) : null}
                    {!isInitialSessionLoading && !messages.length ? (
                      <Empty className="min-h-full border-0">
                        <EmptyHeader className="max-w-md gap-2">
                          <EmptyTitle className="text-lg md:text-xl">
                            {t("Busca y pregunta")}
                          </EmptyTitle>
                          <EmptyDescription className="text-sm">
                            {t(
                              "Encuentra uno o varios documentos rápidamente, o pregunta sobre los archivos que ya subiste y procesaste.",
                            )}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : null}
                    {messages.map((chatMessage) => (
                      <MessageScrollerItem
                        key={chatMessage.id}
                        messageId={chatMessage.id}
                        scrollAnchor={chatMessage.role === "user"}
                      >
                        <Message
                          align={chatMessage.role === "user" ? "end" : "start"}
                        >
                          <MessageContent>
                            {chatMessage.role === "assistant" ? (
                              <div className="max-w-full overflow-hidden text-xs/relaxed">
                                <AssistantMarkdown
                                  content={
                                    chatMessage.content ||
                                    t("Preparando respuesta...")
                                  }
                                />
                              </div>
                            ) : (
                              <Bubble align="end" variant="default">
                                <BubbleContent>
                                  {chatMessage.content}
                                </BubbleContent>
                              </Bubble>
                            )}
                            {chatMessage.role === "assistant" &&
                            chatMessage.references.length ? (
                              <Marker>
                                <MarkerIcon>
                                  <IconSearch />
                                </MarkerIcon>
                                <MarkerContent>
                                  {buildDocumentsReadStatus(
                                    uniqueReferencedDocuments({
                                      documents,
                                      references: chatMessage.references,
                                    }),
                                    t,
                                  )}
                                </MarkerContent>
                              </Marker>
                            ) : null}
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    ))}
                    {chatStatusText ? (
                      <MessageScrollerItem messageId="chat-status">
                        <Marker render={<output />}>
                          <MarkerIcon>
                            {isPending ? <Spinner /> : <IconSearch />}
                          </MarkerIcon>
                          <MarkerContent className={isPending ? "shimmer" : ""}>
                            {chatStatusText}
                          </MarkerContent>
                        </Marker>
                      </MessageScrollerItem>
                    ) : null}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
              </MessageScroller>
            </MessageScrollerProvider>
          </div>

          {selectedQuestionDocuments.length ? (
            <div className="flex flex-wrap items-center gap-2">
              {selectedQuestionDocuments.map((document) => (
                <Badge key={document.id} variant="secondary">
                  {document.title}
                  <button
                    className="ml-1 rounded-sm text-muted-foreground hover:text-foreground"
                    onClick={() => toggleQuestionDocument(document.id)}
                    type="button"
                  >
                    ×
                    <span className="sr-only">
                      {t("Quitar documento", { title: document.title })}
                    </span>
                  </button>
                </Badge>
              ))}
            </div>
          ) : null}

          <InputGroup>
            <InputGroupAddon>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<InputGroupButton disabled={isPending} />}
                >
                  <IconPlus />
                  <span className="sr-only">{t("Acciones del chat")}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      onClick={() =>
                        window.dispatchEvent(new Event("docusai:upload-pdf"))
                      }
                    >
                      <IconFileContent />
                      {t("Subir archivo")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        window.dispatchEvent(new Event("docusai:upload-image"))
                      }
                    >
                      <IconPhoto />
                      {t("Subir imagen")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setIsDocumentPickerOpen(true)}
                    >
                      <IconFilePlus />
                      {t("Agregar documento")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </InputGroupAddon>
            <InputGroupInput
              disabled={isPending}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  submitQuestion();
                }
              }}
              placeholder={t("Ej: ¿qué necesito entender de estos documentos?")}
              ref={questionInputRef}
            />
            <InputGroupAddon>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<InputGroupButton disabled={isPending} />}
                >
                  <IconMessageCircleCog />
                  <span className="sr-only">{t("Modo de respuesta")}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuGroup>
                    <DropdownMenuItem>{t("Directo")}</DropdownMenuItem>
                    <DropdownMenuItem>{t("Explicativo")}</DropdownMenuItem>
                    <DropdownMenuItem>{t("Detallado")}</DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <InputGroupButton disabled={isPending} onClick={submitQuestion}>
                {isPending ? <Spinner /> : <IconSend />}
                <span className="sr-only">{t("Enviar")}</span>
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <Separator className="hidden xl:block" orientation="vertical" />

        <aside className="hidden min-h-0 min-w-0 flex-col gap-4 overflow-hidden overscroll-none py-4 md:py-6 xl:flex">
          {relatedDocumentsPanel}
        </aside>
      </section>
    </div>
  );
}
