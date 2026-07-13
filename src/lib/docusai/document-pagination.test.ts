import assert from "node:assert/strict";
import test from "node:test";

import { normalizeDocumentPageRequest } from "./document-pagination";

test("clamps invalid document page parameters", () => {
  assert.deepEqual(normalizeDocumentPageRequest("-4", "999"), {
    offset: 0,
    limit: 48,
  });
  assert.deepEqual(normalizeDocumentPageRequest("24", "12"), {
    offset: 24,
    limit: 12,
  });
});
