import { NextResponse } from "next/server";
import { z } from "zod";

import {
  getCurrentUserAndOrganization,
  getOrganizationSlugFromRequest,
} from "@/lib/docusai/supabase-store";
import { createClient } from "@/lib/supabase/server";

const submitFeedbackSchema = z.object({
  message: z.string().trim().min(3).max(2000),
  pagePath: z.string().trim().max(500).optional(),
  rating: z.coerce.number().int().min(1).max(5),
});

export async function POST(request: Request) {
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
      { error: "No encontré el workspace actual." },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = submitFeedbackSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Escribe un feedback válido." },
      { status: 400 },
    );
  }

  const { error } = await supabase.from("app_feedback").insert({
    organization_id: context.organizationId,
    user_id: context.userId,
    message: parsed.data.message,
    page_path: parsed.data.pagePath || null,
    rating: parsed.data.rating,
    user_agent: request.headers.get("user-agent"),
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "No pude guardar el feedback." },
      { status: 400 },
    );
  }

  return NextResponse.json({ feedback: { submitted: true } }, { status: 201 });
}
