alter table public.app_feedback
  add column if not exists rating smallint not null default 3
    check (rating between 1 and 5),
  add constraint app_feedback_page_path_length
    check (page_path is null or char_length(page_path) <= 500);

drop policy if exists "feedback org members read" on public.app_feedback;

create policy "feedback author read" on public.app_feedback
  for select using (public.is_org_member(organization_id) and user_id = auth.uid());
