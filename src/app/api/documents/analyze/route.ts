import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

async function getRequiredSupabaseContext(request: Request) {
  const supabase = await createClient();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase no está configurado." },
      { status: 503 },
    );
  }

  const context = await getCurrentUserAndOrganization(supabase, {
    organizationSlug: getOrganizationSlugFromRequest(request),
  });

  if (!context?.userId) {
    return NextResponse.json(
      { error: "Debes iniciar sesión." },
      { status: 401 },
    );
  }

  if (!context.organizationId) {
    return NextResponse.json(
      { error: "Debes crear una organización." },
      { status: 409 },
    );
  }

  return null;
}

async function getBasicPageCount(file: File) {
  if (file.type !== "application/pdf") {
    return 1;
  }

  try {
    const pdf = await PDFDocument.load(await file.arrayBuffer(), {
      ignoreEncryption: true,
    });

    return pdf.getPageCount();
  } catch {
    return 1;
  }
}

export async function POST(request: Request) {
  const authError = await getRequiredSupabaseContext(request);

  if (authError) {
    return authError;
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Debes enviar un archivo PDF o imagen." },
      { status: 400 },
    );
  }

  if (!(file.type === "application/pdf" || file.type.startsWith("image/"))) {
    return NextResponse.json(
      { error: "Solo se permiten PDF o imágenes." },
      { status: 400 },
    );
  }

  return NextResponse.json({
    fileType: file.type.startsWith("image/") ? "image" : "pdf",
    pages: await getBasicPageCount(file),
  });
}
