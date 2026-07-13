import type {
  DocusChatMessage,
  DocusChatSession,
  DocusDocumentRecord,
} from "@/lib/docusai/schemas";

type DocumentsResponse = {
  documents: DocusDocumentRecord[];
};

type MessagesResponse = {
  messages: DocusChatMessage[];
  sessions?: DocusChatSession[];
};

export type ChatBootstrapData = {
  documents: DocusDocumentRecord[];
  messages: DocusChatMessage[];
  sessions: DocusChatSession[];
};

export type ChatSessionMessagesData = {
  messages: DocusChatMessage[];
  sessions: DocusChatSession[];
};

type ApiErrorResponse = {
  error?: string;
};

async function readJsonResponse<T>(response: Response): Promise<T | null> {
  const text = await response.text();

  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function readApiError(response: Response, fallback: string) {
  const data = await readJsonResponse<ApiErrorResponse>(response);

  return data?.error || fallback;
}

export function orgHeaders(orgSlug: string) {
  return { "x-docusai-org-slug": orgSlug };
}

export async function fetchChatBootstrap(
  orgSlug: string,
): Promise<ChatBootstrapData> {
  const [documentsResponse, messagesResponse] = await Promise.all([
    fetch("/api/documents", { headers: orgHeaders(orgSlug) }),
    fetch("/api/chat", { headers: orgHeaders(orgSlug) }),
  ]);

  if (!documentsResponse.ok) {
    throw new Error(
      await readApiError(documentsResponse, "No pude cargar documentos."),
    );
  }

  if (!messagesResponse.ok) {
    throw new Error(
      await readApiError(messagesResponse, "No pude cargar el chat."),
    );
  }

  const documentsData =
    await readJsonResponse<DocumentsResponse>(documentsResponse);
  const messagesData =
    await readJsonResponse<MessagesResponse>(messagesResponse);

  if (!documentsData || !messagesData) {
    throw new Error("La respuesta inicial llegó vacía o inválida.");
  }

  return {
    documents: documentsData.documents,
    messages: messagesData.messages,
    sessions: messagesData.sessions || [],
  };
}

export async function fetchChatSessionMessages(input: {
  orgSlug: string;
  sessionId: string;
}): Promise<ChatSessionMessagesData> {
  const response = await fetch(`/api/chat?sessionId=${input.sessionId}`, {
    headers: orgHeaders(input.orgSlug),
  });

  if (!response.ok) {
    throw new Error(
      await readApiError(response, "No pude cargar la conversación."),
    );
  }

  const data = await readJsonResponse<MessagesResponse>(response);

  if (!data) {
    throw new Error("La conversación llegó vacía o inválida.");
  }

  return { messages: data.messages, sessions: data.sessions || [] };
}
