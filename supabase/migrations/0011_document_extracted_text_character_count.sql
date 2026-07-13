alter table public.documents
  add column if not exists extracted_text_character_count integer
  generated always as (char_length(extracted_text)) stored;

create index if not exists documents_org_extracted_text_character_count_idx
  on public.documents (organization_id, extracted_text_character_count);
