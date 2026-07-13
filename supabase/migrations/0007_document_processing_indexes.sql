create index if not exists documents_org_status_created_idx
  on public.documents (organization_id, status, created_at desc);

create index if not exists documents_org_updated_idx
  on public.documents (organization_id, updated_at desc);

create index if not exists document_pages_org_document_page_idx
  on public.document_pages (organization_id, document_id, page_number);

create index if not exists document_chunks_org_document_idx
  on public.document_chunks (organization_id, document_id);

create index if not exists document_chunks_document_idx
  on public.document_chunks (document_id);

create index if not exists folders_org_name_idx
  on public.folders (organization_id, name);

notify pgrst, 'reload schema';
