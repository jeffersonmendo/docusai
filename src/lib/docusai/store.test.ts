import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import type * as localStorageModule from "./local-storage";
import type * as storeModule from "./store";

let store: typeof storeModule;
let localStorage: typeof localStorageModule;

test.before(async () => {
  process.env.DOCUSAI_DATA_DIR = await mkdtemp(
    path.join(tmpdir(), "docusai-test-"),
  );
  store = await import("./store");
  localStorage = await import("./local-storage");
});

test.after(async () => {
  if (process.env.DOCUSAI_DATA_DIR) {
    await rm(process.env.DOCUSAI_DATA_DIR, { force: true, recursive: true });
  }
});

test.beforeEach(() => {
  store.resetDocusaiStoreForTests();
});

test("uploadDocument stores a PDF as a ready organization document", () => {
  const document = store.uploadDocument({
    organizationId: store.demoOrganizationId,
    uploadedBy: "test-user",
    fileName: "factura-luz-test.pdf",
    fileType: "pdf",
    mimeType: "application/pdf",
    size: 2048,
    extractedText: "Factura de luz pagada el 1 de julio de 2026",
  });

  assert.equal(document.status, "ready");
  assert.equal(document.organizationId, store.demoOrganizationId);
  assert.equal(document.category, "General");
  assert.deepEqual(document.tags, []);
});

test("searchDocuments filters by organization before returning matches", () => {
  store.uploadDocument({
    organizationId: "org_private",
    uploadedBy: "test-user",
    fileName: "contrato-secreto.pdf",
    fileType: "pdf",
    mimeType: "application/pdf",
    size: 1024,
    extractedText: "Contrato secreto de otra organización",
  });

  const matches = store.searchDocuments(
    "contrato secreto",
    store.demoOrganizationId,
  );

  assert.equal(
    matches.some(({ document }) => document.organizationId === "org_private"),
    false,
  );
});

test("askDocuments returns cited document references for related questions", () => {
  const result = store.askDocuments({
    organizationId: store.demoOrganizationId,
    sessionId: "test-session",
    question: "luz",
  });

  const assistantMessage = result.messages.find(
    (message) => message.role === "assistant",
  );

  assert.ok(assistantMessage);
  assert.ok(assistantMessage.references.length > 0);
  assert.ok(result.relatedDocuments.length > 0);
});

test("saveDocumentFile persists upload bytes and updates the document path", async () => {
  const document = store.uploadDocument({
    organizationId: store.demoOrganizationId,
    uploadedBy: "test-user",
    fileName: "recibo.pdf",
    fileType: "pdf",
    mimeType: "application/pdf",
    size: 4,
    extractedText: "recibo de agua",
  });

  const relativePath = await localStorage.saveDocumentFile({
    organizationId: store.demoOrganizationId,
    documentId: document.id,
    fileName: "recibo.pdf",
    bytes: new TextEncoder().encode("demo").buffer,
  });
  const updatedDocument = store.updateDocumentFilePath(
    document.id,
    relativePath,
  );
  const file = await localStorage.readDocumentFile(relativePath);

  assert.equal(updatedDocument?.originalFilePath, relativePath);
  assert.equal(file.toString(), "demo");
});
