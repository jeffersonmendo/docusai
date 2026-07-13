import assert from "node:assert/strict";
import test from "node:test";

import type { SupabaseClient } from "@supabase/supabase-js";

import { deleteSupabaseFolder, updateSupabaseFolder } from "./folder-actions";

type Call = readonly [string, unknown?, unknown?];

type FakeMutationOptions = {
  data?: unknown;
  error?: { message: string } | null;
};

function createFakeSupabaseMutation(options: FakeMutationOptions = {}) {
  const calls: Call[] = [];
  const result = { data: options.data ?? null, error: options.error ?? null };

  const builder = {
    error: result.error,
    delete() {
      calls.push(["delete"]);
      return this;
    },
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

test("updateSupabaseFolder renames only inside the active organization", async () => {
  const { calls, supabase } = createFakeSupabaseMutation({
    data: {
      id: "folder_1",
      organization_id: "org_1",
      name: "Contratos",
      parent_id: null,
      created_by: "user_1",
      created_at: "2026-07-05T00:00:00.000Z",
    },
  });

  const folder = await updateSupabaseFolder({
    supabase,
    folderId: "folder_1",
    organizationId: "org_1",
    name: "Contratos",
  });

  assert.equal(folder.name, "Contratos");
  assert.deepEqual(calls, [
    ["from", "folders"],
    ["update", { name: "Contratos" }],
    ["eq", "id", "folder_1"],
    ["eq", "organization_id", "org_1"],
    ["select", "id, organization_id, name, parent_id, created_by, created_at"],
    ["single"],
  ]);
});

test("deleteSupabaseFolder deletes only inside the active organization", async () => {
  const { calls, supabase } = createFakeSupabaseMutation();

  await deleteSupabaseFolder({
    supabase,
    folderId: "folder_1",
    organizationId: "org_1",
  });

  assert.deepEqual(calls, [
    ["from", "folders"],
    ["delete"],
    ["eq", "id", "folder_1"],
    ["eq", "organization_id", "org_1"],
  ]);
});
