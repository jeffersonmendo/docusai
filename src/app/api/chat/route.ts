import type { SupabaseClient } from "@supabase/supabase-js";
import { createTextStreamResponse } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { generateChatSessionMetadata } from "@/lib/docusai/ai";
import { streamDocusaiToolChat } from "@/lib/docusai/chat-tools";
import {
  isUsableDocumentEvidence,
  retrieveDocumentsForQuestion,
} from "@/lib/docusai/document-retrieval";
import { createEmbedding } from "@/lib/docusai/embeddings";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";
import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
  listSupabaseChatSessions,
  listSupabaseDocuments,
  listSupabaseFolders,
  listSupabaseMessages,
  updateSupabaseDocument,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

const chatRequestSchema = z.object({
  sessionId: z.string().optional(),
  question: z.string().min(1),
  documentIds: z.array(z.string().uuid()).optional().default([]),
});

const MAX_RELATED_DOCUMENTS = 5;
const MIN_VECTOR_SIMILARITY = 0.45;

const uuidSchema = z.string().uuid();

const isUuid = (value: string | undefined) =>
  Boolean(value && uuidSchema.safeParse(value).success);

type MatchChunkRow = {
  id: string;
  document_id: string;
  page_number: number;
  content: string;
  similarity: number;
};

function uniqueDocumentsById(documents: DocusDocumentRecord[]) {
  const uniqueDocuments = new Map<string, DocusDocumentRecord>();

  for (const document of documents) {
    uniqueDocuments.set(document.id, document);
  }

  return Array.from(uniqueDocuments.values());
}

async function getRequiredSupabaseContext(request: Request) {
  const supabase = await createClient();

  if (!supabase) {
    return {
      error: NextResponse.json(
        { error: "Supabase no está configurado." },
        { status: 503 },
      ),
      supabase: null,
      context: null,
    };
  }

  const context = await getCurrentUserAndOrganization(supabase, {
    organizationSlug: getOrganizationSlugFromRequest(request),
  });

  if (!context?.userId) {
    return {
      error: NextResponse.json(
        { error: "Debes iniciar sesión." },
        { status: 401 },
      ),
      supabase: null,
      context: null,
    };
  }

  if (!context.organizationId) {
    return {
      error: NextResponse.json(
        { error: "Debes crear una organización." },
        { status: 409 },
      ),
      supabase: null,
      context: null,
    };
  }

  return { error: null, supabase, context };
}

function getRequestOrigin(request: Request) {
  const origin = request.headers.get("origin");

  if (origin) {
    return origin;
  }

  const referer = request.headers.get("referer");

  if (referer) {
    return new URL(referer).origin;
  }

  return new URL(request.url).origin;
}

function getRequestLocale(request: Request) {
  const referer = request.headers.get("referer");
  const pathname = referer
    ? new URL(referer).pathname
    : new URL(request.url).pathname;
  const locale = pathname.split("/").filter(Boolean)[0];

  return locale === "en" ? "en" : "es";
}

async function retrievePreliminaryDocumentsForHeaders(input: {
  allDocuments: DocusDocumentRecord[];
  folders: Awaited<ReturnType<typeof listSupabaseFolders>>;
  organizationId: string;
  question: string;
  supabase: SupabaseClient;
}) {
  if (!process.env.OPENAI_API_KEY) {
    return [];
  }

  try {
    const questionEmbedding = await createEmbedding(input.question);
    const { data, error } = await input.supabase.rpc("match_document_chunks", {
      query_embedding: questionEmbedding,
      match_organization_id: input.organizationId,
      match_count: 8,
    });

    if (error) {
      return [];
    }

    const usableDocuments = input.allDocuments.filter(isUsableDocumentEvidence);
    const vectorDocuments = uniqueDocumentsById(
      ((data || []) as MatchChunkRow[])
        .filter((chunk) => {
          const document = usableDocuments.find(
            (item) => item.id === chunk.document_id,
          );

          return Boolean(document) && chunk.similarity >= MIN_VECTOR_SIMILARITY;
        })
        .map((chunk) =>
          usableDocuments.find((document) => document.id === chunk.document_id),
        )
        .filter((document): document is DocusDocumentRecord =>
          Boolean(document),
        ),
    );

    return retrieveDocumentsForQuestion({
      allDocuments: input.allDocuments,
      explicitDocuments: [],
      folders: input.folders,
      maxDocuments: MAX_RELATED_DOCUMENTS,
      plan: null,
      question: input.question,
      vectorDocuments,
    });
  } catch {
    return [];
  }
}

async function getOrCreateSessionMetadata(input: {
  documents: DocusDocumentRecord[];
  organizationId: string;
  question: string;
  sessionId: string;
  supabase: SupabaseClient;
}) {
  const { data: existingSession } = await input.supabase
    .from("chat_sessions")
    .select("id, title, description")
    .eq("id", input.sessionId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (existingSession) {
    return {
      title: existingSession.title as string,
      description: existingSession.description as string,
    };
  }

  return generateChatSessionMetadata({
    question: input.question,
    documents: input.documents,
  });
}

export async function GET(request: Request) {
  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("sessionId") || undefined;

  try {
    if (!sessionId || !isUuid(sessionId)) {
      const sessions = await listSupabaseChatSessions({
        supabase,
        organizationId: context.organizationId,
      });

      return NextResponse.json({ messages: [], sessions });
    }

    const messages = await listSupabaseMessages({
      supabase,
      organizationId: context.organizationId,
      sessionId,
    });
    const sessions = await listSupabaseChatSessions({
      supabase,
      organizationId: context.organizationId,
      sessionId,
    });

    return NextResponse.json({ messages, sessions });
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error ? caught.message : "No pude cargar el chat.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const parsed = chatRequestSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pregunta inválida.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { error, supabase, context } =
    await getRequiredSupabaseContext(request);

  if (error) {
    return error;
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      {
        error:
          "La IA todavía no está configurada. Falta configurar OPENAI_API_KEY.",
      },
      { status: 503 },
    );
  }

  const sessionId =
    parsed.data.sessionId && isUuid(parsed.data.sessionId)
      ? parsed.data.sessionId
      : crypto.randomUUID();

  const appOrigin = getRequestOrigin(request);
  const locale = getRequestLocale(request);
  const allDocuments = await listSupabaseDocuments(
    supabase,
    context.organizationId,
  );
  const folders = await listSupabaseFolders({
    supabase,
    organizationId: context.organizationId,
  });
  const selectedDocuments = allDocuments.filter((document) =>
    parsed.data.documentIds.includes(document.id),
  );
  const preliminaryDocuments = selectedDocuments.length
    ? selectedDocuments.filter(isUsableDocumentEvidence)
    : await retrievePreliminaryDocumentsForHeaders({
        allDocuments,
        folders,
        organizationId: context.organizationId,
        question: parsed.data.question,
        supabase,
      });
  const sessionMetadata = await getOrCreateSessionMetadata({
    documents: preliminaryDocuments,
    organizationId: context.organizationId,
    question: parsed.data.question,
    sessionId,
    supabase,
  });

  await supabase.from("chat_sessions").upsert(
    {
      id: sessionId,
      organization_id: context.organizationId,
      user_id: context.userId,
      title: sessionMetadata.title,
      description: sessionMetadata.description,
    },
    { ignoreDuplicates: true, onConflict: "id" },
  );

  const { data: userMessage, error: userMessageError } = await supabase
    .from("chat_messages")
    .insert({
      session_id: sessionId,
      organization_id: context.organizationId,
      user_id: context.userId,
      role: "user",
      content: parsed.data.question,
    })
    .select("id")
    .single();

  if (userMessageError) {
    return NextResponse.json(
      { error: userMessageError.message },
      { status: 400 },
    );
  }

  const toolChat = streamDocusaiToolChat({
    allDocuments,
    appOrigin,
    folders,
    locale,
    orgSlug: context.organizationSlug,
    organizationId: context.organizationId,
    question: parsed.data.question,
    selectedDocumentIds: parsed.data.documentIds,
    sessionId,
    supabase,
    userId: context.userId,
  });
  let assistantContent = "";
  const persistedAnswerStream = toolChat.stream.pipeThrough(
    new TransformStream<string, string>({
      transform(chunk, controller) {
        assistantContent += chunk;
        controller.enqueue(chunk);
      },
      async flush() {
        const finalDocuments = uniqueDocumentsById([
          ...toolChat.getUsedDocuments(),
          ...preliminaryDocuments,
        ]).slice(0, MAX_RELATED_DOCUMENTS);

        if (finalDocuments.length) {
          await Promise.all(
            finalDocuments.map((document) =>
              updateSupabaseDocument({
                supabase,
                documentId: document.id,
                organizationId: context.organizationId,
                lastAskedAt: new Date().toISOString(),
              }),
            ),
          );
        }

        const { data: assistantMessage } = await supabase
          .from("chat_messages")
          .insert({
            session_id: sessionId,
            organization_id: context.organizationId,
            user_id: context.userId,
            role: "assistant",
            content:
              assistantContent.trim() ||
              "No encontré una respuesta útil con los documentos disponibles.",
          })
          .select("id")
          .single();

        if (assistantMessage?.id && finalDocuments.length) {
          await supabase.from("message_document_references").insert(
            finalDocuments.map((document) => ({
              message_id: assistantMessage.id,
              document_id: document.id,
              page_number: 1,
              relevance_score: 0.5,
            })),
          );
        }
      },
    }),
  );

  const headers = new Headers(toolChat.headers);
  headers.set(
    "x-docusai-related-document-ids",
    encodeURIComponent(
      JSON.stringify(preliminaryDocuments.map((document) => document.id)),
    ),
  );
  headers.set(
    "x-docusai-document-search-mode",
    preliminaryDocuments.length ? "searched" : "skipped",
  );
  headers.set("x-docusai-session-id", sessionId);
  headers.set("x-docusai-user-message-id", userMessage.id);
  headers.set(
    "x-docusai-session-title",
    encodeURIComponent(sessionMetadata.title),
  );
  headers.set(
    "x-docusai-session-description",
    encodeURIComponent(sessionMetadata.description),
  );

  return createTextStreamResponse({
    headers,
    stream: persistedAnswerStream,
  });
}
