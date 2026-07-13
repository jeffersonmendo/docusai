create table if not exists public.app_feedback (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  message text not null check (char_length(trim(message)) between 3 and 2000),
  page_path text,
  user_agent text,
  status text not null default 'open' check (status in ('open', 'reviewed', 'closed')),
  created_at timestamptz not null default now()
);

alter table public.app_feedback enable row level security;

create index if not exists app_feedback_org_created_idx
  on public.app_feedback (organization_id, created_at desc);

create policy "feedback org members insert" on public.app_feedback
  for insert with check (public.is_org_member(organization_id) and user_id = auth.uid());

create policy "feedback org members read" on public.app_feedback
  for select using (public.is_org_member(organization_id));
