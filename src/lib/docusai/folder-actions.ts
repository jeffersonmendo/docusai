import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocusFolderRecord } from "./supabase-store";

const folderSelect =
  "id, organization_id, name, parent_id, created_by, created_at";

type SupabaseFolderRow = {
  id: string;
  organization_id: string;
  name: string;
  parent_id: string | null;
  created_by: string | null;
  created_at: string;
};

function mapFolder(row: SupabaseFolderRow): DocusFolderRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    parentId: row.parent_id,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function updateSupabaseFolder(input: {
  folderId: string;
  name: string;
  organizationId: string;
  supabase: SupabaseClient;
}): Promise<DocusFolderRecord> {
  const { data, error } = await input.supabase
    .from("folders")
    .update({ name: input.name })
    .eq("id", input.folderId)
    .eq("organization_id", input.organizationId)
    .select(folderSelect)
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Carpeta no encontrada.");
  }

  return mapFolder(data as SupabaseFolderRow);
}

export async function deleteSupabaseFolder(input: {
  folderId: string;
  organizationId: string;
  supabase: SupabaseClient;
}): Promise<void> {
  const { error } = await input.supabase
    .from("folders")
    .delete()
    .eq("id", input.folderId)
    .eq("organization_id", input.organizationId);

  if (error) {
    throw new Error(error.message || "Carpeta no encontrada.");
  }
}
