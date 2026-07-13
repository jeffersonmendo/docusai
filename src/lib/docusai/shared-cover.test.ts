import assert from "node:assert/strict";
import test from "node:test";

import { getSharedCoverStorageSource } from "./shared-link-access";

test("prefers a generated thumbnail for a shared document cover", () => {
  assert.deepEqual(
    getSharedCoverStorageSource({
      file_type: "pdf",
      original_file_path: "org/document.pdf",
      thumbnail_path: "org/cover.jpg",
    }),
    { bucket: "document-thumbnails", path: "org/cover.jpg" },
  );
});

test("never uses original document content as a shared cover", () => {
  assert.equal(
    getSharedCoverStorageSource({
      file_type: "image",
      original_file_path: "org/photo.jpg",
      thumbnail_path: null,
    }),
    null,
  );
  assert.equal(
    getSharedCoverStorageSource({
      file_type: "word",
      original_file_path: "org/document.docx",
      thumbnail_path: null,
    }),
    null,
  );
});
