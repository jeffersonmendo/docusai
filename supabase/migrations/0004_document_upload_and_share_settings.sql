alter table public.documents
  add column if not exists ai_context text;

alter table public.shared_links
  add column if not exists access_mode text not null default 'anyone_with_link',
  add column if not exists allowed_email text;
