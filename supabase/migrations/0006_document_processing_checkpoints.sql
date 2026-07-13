alter table public.documents
  add column if not exists processing_stage text not null default 'uploaded',
  add column if not exists retry_count integer not null default 0,
  add column if not exists processing_started_at timestamptz,
  add column if not exists metadata_generated_at timestamptz,
  add column if not exists embeddings_generated_at timestamptz;

update public.documents
set processing_stage = case
  when status = 'ready' then 'ready'
  when status = 'failed' then 'failed'
  else processing_stage
end
where processing_stage in ('uploaded', 'processing');

notify pgrst, 'reload schema';
