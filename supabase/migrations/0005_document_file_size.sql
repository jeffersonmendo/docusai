alter table public.documents
  add column if not exists file_size_bytes bigint;

notify pgrst, 'reload schema';
