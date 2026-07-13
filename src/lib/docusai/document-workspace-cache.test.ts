import assert from "node:assert/strict";
import test from "node:test";
import { upsertDocumentIntoWorkspaceCache } from "./document-workspace-cache";
import type { DocusDocumentRecord } from "./schemas";

const document = { id: "new-document" } as DocusDocumentRecord;

test("upserts an uploaded document into the first infinite-query page", () => {
  const current = {
    pageParams: [0],
    pages: [
      {
        documents: [{ id: "existing" } as DocusDocumentRecord],
        folders: [],
        hasMore: false,
        nextOffset: 1,
      },
    ],
  };

  const result = upsertDocumentIntoWorkspaceCache(current, document);

  assert.deepEqual(
    result?.pages[0]?.documents.map((item) => item.id),
    ["new-document", "existing"],
  );
});

test("does not throw when the workspace cache has no pages", () => {
  assert.deepEqual(
    upsertDocumentIntoWorkspaceCache({ pageParams: [], pages: [] }, document),
    { pageParams: [], pages: [] },
  );
});
