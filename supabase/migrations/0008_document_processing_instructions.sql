alter table public.documents
  add column if not exists processing_instructions jsonb not null default '{}';

notify pgrst, 'reload schema';
