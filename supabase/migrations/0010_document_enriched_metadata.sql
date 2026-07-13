alter table public.documents
  add column if not exists mime_type text,
  add column if not exists file_extension text,
  add column if not exists content_hash text,
  add column if not exists detected_language text,
  add column if not exists user_notes text,
  add column if not exists last_opened_at timestamptz,
  add column if not exists last_asked_at timestamptz,
  add column if not exists processing_version text,
  add column if not exists ocr_model text,
  add column if not exists metadata_model text,
  add column if not exists embedding_model text;

create index if not exists documents_org_content_hash_idx
  on public.documents (organization_id, content_hash)
  where content_hash is not null;

create index if not exists documents_org_detected_language_idx
  on public.documents (organization_id, detected_language)
  where detected_language is not null;

create table if not exists public.document_codes (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  page_number integer not null default 1,
  format text not null default 'qr_code',
  kind text not null default 'unknown',
  raw_value text not null,
  bounding_box jsonb,
  confidence double precision,
  image_path text,
  created_at timestamptz not null default now(),
  unique (document_id, page_number, format, raw_value)
);

alter table public.document_codes enable row level security;

create policy "document codes org members" on public.document_codes
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));

create index if not exists document_codes_org_document_idx
  on public.document_codes (organization_id, document_id);

create index if not exists document_codes_org_kind_idx
  on public.document_codes (organization_id, kind);

