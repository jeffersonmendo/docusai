create extension if not exists vector;
create extension if not exists pgcrypto;

create type public.organization_role as enum ('owner', 'admin', 'member', 'viewer');
create type public.document_status as enum ('uploading', 'processing', 'ready', 'failed');
create type public.document_visibility as enum ('private', 'organization', 'public', 'link');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  description text,
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan text not null default 'free',
  public_profile_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.organization_role not null default 'member',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table public.folders (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  parent_id uuid references public.folders(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete set null,
  uploaded_by uuid references auth.users(id) on delete set null,
  title text not null,
  description text not null default '',
  category text not null default 'General',
  tags text[] not null default '{}',
  status public.document_status not null default 'uploading',
  visibility public.document_visibility not null default 'organization',
  file_type text not null,
  original_file_path text not null,
  processed_file_path text,
  thumbnail_path text,
  extracted_text text not null default '',
  ai_summary text not null default '',
  detected_date date,
  allow_download boolean not null default true,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.document_pages (
  id uuid primary key default extensions.gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  page_number integer not null,
  image_path text,
  text text not null default '',
  width integer,
  height integer,
  created_at timestamptz not null default now(),
  unique (document_id, page_number)
);

create table public.document_chunks (
  id uuid primary key default extensions.gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  page_number integer not null default 1,
  content text not null,
  embedding vector(1536),
  created_at timestamptz not null default now()
);

create index document_chunks_embedding_idx on public.document_chunks using hnsw (embedding vector_cosine_ops);
create index document_chunks_org_idx on public.document_chunks (organization_id);

create table public.chat_sessions (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  title text not null default 'Nueva conversación',
  created_at timestamptz not null default now()
);

create table public.chat_messages (
  id uuid primary key default extensions.gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create table public.message_document_references (
  id uuid primary key default extensions.gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  page_number integer not null default 1,
  relevance_score double precision not null default 0,
  created_at timestamptz not null default now()
);

create table public.shared_links (
  id uuid primary key default extensions.gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  password_hash text,
  expires_at timestamptz,
  allow_download boolean not null default true,
  is_active boolean not null default true,
  view_count integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.folders enable row level security;
alter table public.documents enable row level security;
alter table public.document_pages enable row level security;
alter table public.document_chunks enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.message_document_references enable row level security;
alter table public.shared_links enable row level security;
alter table public.audit_logs enable row level security;

create function public.is_org_member(target_org_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members om
    where om.organization_id = target_org_id
      and om.user_id = auth.uid()
      and om.status = 'active'
  );
$$;

create policy "profiles own row" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy "organizations visible to members" on public.organizations
  for select using (public.is_org_member(id));
create policy "organizations insert by owner" on public.organizations
  for insert with check (owner_id = auth.uid());
create policy "organizations update by owner" on public.organizations
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "members visible to org members" on public.organization_members
  for select using (public.is_org_member(organization_id));
create policy "members insert self owner" on public.organization_members
  for insert with check (user_id = auth.uid());

create policy "folders org members" on public.folders
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "documents org members" on public.documents
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "pages org members" on public.document_pages
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "chunks org members" on public.document_chunks
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "chat sessions org members" on public.chat_sessions
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "chat messages org members" on public.chat_messages
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "message refs through message org" on public.message_document_references
  for all using (
    exists (
      select 1 from public.chat_messages cm
      where cm.id = message_id and public.is_org_member(cm.organization_id)
    )
  );
create policy "shared links org members" on public.shared_links
  for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "audit logs org members" on public.audit_logs
  for select using (public.is_org_member(organization_id));

insert into storage.buckets (id, name, public)
values
  ('document-originals', 'document-originals', false),
  ('document-processed', 'document-processed', false),
  ('document-thumbnails', 'document-thumbnails', false),
  ('organization-assets', 'organization-assets', false),
  ('user-avatars', 'user-avatars', false)
on conflict (id) do nothing;

create policy "storage read own org files" on storage.objects
  for select using (
    bucket_id in ('document-originals', 'document-processed', 'document-thumbnails')
    and public.is_org_member((string_to_array(name, '/'))[1]::uuid)
  );

create policy "storage insert own org files" on storage.objects
  for insert with check (
    bucket_id in ('document-originals', 'document-processed', 'document-thumbnails')
    and public.is_org_member((string_to_array(name, '/'))[1]::uuid)
  );

create function public.match_document_chunks(
  query_embedding vector(1536),
  match_organization_id uuid,
  match_count int default 5
)
returns table (
  id uuid,
  document_id uuid,
  page_number integer,
  content text,
  similarity double precision
)
language sql
stable
as $$
  select
    dc.id,
    dc.document_id,
    dc.page_number,
    dc.content,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.document_chunks dc
  where dc.organization_id = match_organization_id
    and public.is_org_member(dc.organization_id)
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;
