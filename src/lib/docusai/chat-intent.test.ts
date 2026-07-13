import assert from "node:assert/strict";
import test from "node:test";

import {
  shouldAnswerDocumentListFromContent,
  shouldSkipWorkspaceActionPlanning,
  shouldTreatAsDocumentLookup,
} from "./chat-intent";

test("shouldAnswerDocumentListFromContent promotes a specific found document to content QA", () => {
  assert.equal(
    shouldAnswerDocumentListFromContent({
      documentCount: 1,
      isExplicitInventoryQuery: false,
      searchTerm: "English certificate",
      usableDocumentCount: 1,
    }),
    true,
  );
});

test("shouldAnswerDocumentListFromContent keeps explicit inventory lists as metadata", () => {
  assert.equal(
    shouldAnswerDocumentListFromContent({
      documentCount: 1,
      isExplicitInventoryQuery: true,
      searchTerm: "English certificate",
      usableDocumentCount: 1,
    }),
    false,
  );
});

test("shouldAnswerDocumentListFromContent does not promote broad or unusable document matches", () => {
  assert.equal(
    shouldAnswerDocumentListFromContent({
      documentCount: 8,
      isExplicitInventoryQuery: false,
      searchTerm: "certificates",
      usableDocumentCount: 8,
    }),
    false,
  );
  assert.equal(
    shouldAnswerDocumentListFromContent({
      documentCount: 1,
      isExplicitInventoryQuery: false,
      searchTerm: "certificate",
      usableDocumentCount: 0,
    }),
    false,
  );
});

test("bare URLs are treated as document lookup evidence, not folder actions", () => {
  const question = "https://martpos.app/es/sale/177714658645511";

  assert.equal(shouldTreatAsDocumentLookup(question), true);
  assert.equal(shouldSkipWorkspaceActionPlanning(question), true);
});

test("URLs with explicit workspace actions can still use action planning", () => {
  const question =
    "mueve el documento https://martpos.app/es/sale/177714658645511 a Recibos";

  assert.equal(shouldTreatAsDocumentLookup(question), false);
  assert.equal(shouldSkipWorkspaceActionPlanning(question), false);
});
