import { NextResponse } from "next/server";

import {
  buildDocumentDownloadFileName,
  contentType,
  fileExtension,
} from "@/lib/docusai/document-download-name";
import { createAdminClient } from "@/lib/supabase/admin";

export type SharedLinkDocumentRow = {
  id: string;
  title: string;
  file_type: string;
  category: string | null;
  detected_date: string | null;
  original_file_path: string;
  processed_file_path?: string | null;
  thumbnail_path?: string | null;
  allow_download: boolean;
};

export type SharedLinkRow = {
  id: string;
  token: string;
  allow_download: boolean;
  access_mode: string;
  allowed_email: string | null;
  expires_at: string | null;
  view_count?: number | null;
  documents: SharedLinkDocumentRow;
};

export type SharedLinkAccessResult =
  | {
      ok: true;
      link: SharedLinkRow;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export function normalizeShareEmail(value: string | null | undefined) {
  return value?.trim().toLowerCase() || null;
}

export { contentType, fileExtension };

export function getSharedCoverStorageSource(
  document: Pick<
    SharedLinkDocumentRow,
    "file_type" | "original_file_path" | "thumbnail_path"
  >,
) {
  if (document.thumbnail_path) {
    return {
      bucket: "document-thumbnails",
      path: document.thumbnail_path,
    };
  }

  return null;
}

export function safeFileName(
  title: string,
  fileType: string,
  category?: string | null,
  detectedDate?: string | null,
) {
  return buildDocumentDownloadFileName({
    title,
    fileType,
    category,
    detectedDate,
  });
}
export async function getSharedLinkAccess(input: {
  request: Request;
  token: string;
  select?: string;
}): Promise<SharedLinkAccessResult> {
  const supabase = createAdminClient();

  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase secret key no está configurada." },
        { status: 503 },
      ),
    };
  }

  const { data, error } = await supabase
    .from("shared_links")
    .select(
      input.select ||
        "id, token, allow_download, access_mode, allowed_email, expires_at, view_count, documents(id, title, file_type, category, detected_date, original_file_path, processed_file_path, thumbnail_path, allow_download)",
    )
    .eq("token", input.token)
    .eq("is_active", true)
    .maybeSingle();
  const link = data as SharedLinkRow | null;

  if (error || !link?.documents) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Enlace no encontrado." },
        { status: 404 },
      ),
    };
  }

  if (link.expires_at && new Date(link.expires_at) < new Date()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Enlace expirado." },
        { status: 410 },
      ),
    };
  }

  if (link.access_mode === "specific_email") {
    const url = new URL(input.request.url);
    const providedEmail = normalizeShareEmail(url.searchParams.get("email"));
    const allowedEmail = normalizeShareEmail(link.allowed_email);

    if (!providedEmail) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Este enlace requiere verificar tu correo.",
            requiresEmail: true,
          },
          { status: 401 },
        ),
      };
    }

    if (!allowedEmail || providedEmail !== allowedEmail) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Este correo no tiene acceso al documento." },
          { status: 403 },
        ),
      };
    }
  }

  return { ok: true, link };
}
