import assert from "node:assert/strict";
import test from "node:test";

import type { SupabaseClient } from "@supabase/supabase-js";

import { updateSupabaseDocument } from "./supabase-store";

type Call = readonly [string, unknown?, unknown?];

type FakeMutationOptions = {
  data?: unknown;
  error?: { message: string } | null;
};

function createFakeSupabaseMutation(options: FakeMutationOptions = {}) {
  const calls: Call[] = [];
  const result = { data: options.data ?? null, error: options.error ?? null };

  const builder = {
    eq(column: string, value: unknown) {
      calls.push(["eq", column, value]);
      return this;
    },
    select(columns: string) {
      calls.push(["select", columns]);
      return this;
    },
    single() {
      calls.push(["single"]);
      return Promise.resolve(result);
    },
    update(payload: unknown) {
      calls.push(["update", payload]);
      return this;
    },
  };

  const supabase = {
    from(table: string) {
      calls.push(["from", table]);
      return builder;
    },
  } as unknown as SupabaseClient;

  return { calls, supabase };
}

function documentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "doc_1",
    organization_id: "org_1",
    folder_id: "folder_2",
    uploaded_by: "user_1",
    title: "Contrato",
    description: "Documento legal",
    category: "Legal",
    tags: ["contrato"],
    status: "ready",
    visibility: "organization",
    file_type: "pdf",
    original_file_path: "org_1/doc_1/original.pdf",
    processed_file_path: null,
    thumbnail_path: null,
    extracted_text: "Contrato de proveedor",
    ai_summary: "Contrato de proveedor",
    detected_date: null,
    allow_download: true,
    is_favorite: false,
    created_at: "2026-07-05T00:00:00.000Z",
    updated_at: "2026-07-05T00:00:00.000Z",
    processing_error: null,
    ...overrides,
  };
}

test("updateSupabaseDocument moves a document to another folder inside the organization", async () => {
  const { calls, supabase } = createFakeSupabaseMutation({
    data: documentRow({ folder_id: "folder_3" }),
  });

  const document = await updateSupabaseDocument({
    supabase,
    documentId: "doc_1",
    organizationId: "org_1",
    folderId: "folder_3",
    updatedAt: "2026-07-05T01:00:00.000Z",
  });

  assert.equal(document.folderId, "folder_3");
  assert.deepEqual(calls, [
    ["from", "documents"],
    [
      "update",
      {
        folder_id: "folder_3",
        updated_at: "2026-07-05T01:00:00.000Z",
      },
    ],
    ["eq", "id", "doc_1"],
    ["eq", "organization_id", "org_1"],
    ["select", "*"],
    ["single"],
  ]);
});

test("updateSupabaseDocument can move a document back to Todos", async () => {
  const { calls, supabase } = createFakeSupabaseMutation({
    data: documentRow({ folder_id: null }),
  });

  const document = await updateSupabaseDocument({
    supabase,
    documentId: "doc_1",
    organizationId: "org_1",
    folderId: null,
    updatedAt: "2026-07-05T01:00:00.000Z",
  });

  assert.equal(document.folderId, null);
  assert.deepEqual(calls[1], [
    "update",
    { folder_id: null, updated_at: "2026-07-05T01:00:00.000Z" },
  ]);
});

test("updateSupabaseDocument favorite updates do not move the document", async () => {
  const { calls, supabase } = createFakeSupabaseMutation({
    data: documentRow({ is_favorite: true }),
  });

  const document = await updateSupabaseDocument({
    supabase,
    documentId: "doc_1",
    organizationId: "org_1",
    isFavorite: true,
    updatedAt: "2026-07-05T01:00:00.000Z",
  });

  assert.equal(document.isFavorite, true);
  assert.deepEqual(calls[1], [
    "update",
    { is_favorite: true, updated_at: "2026-07-05T01:00:00.000Z" },
  ]);
});
