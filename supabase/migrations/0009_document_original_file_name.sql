alter table public.documents
  add column if not exists original_file_name text;

update public.documents
set original_file_name = regexp_replace(original_file_path, '^.*/', '')
where original_file_name is null;

