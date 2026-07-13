import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDocumentEvidenceText,
  retrieveDocumentsForQuestion,
  scoreDocumentEvidence,
} from "./document-retrieval";
import type { DocusDocumentRecord } from "./schemas";

function documentFixture(
  overrides: Partial<DocusDocumentRecord>,
): DocusDocumentRecord {
  return {
    aiContext: null,
    aiSummary: "Certificate for completion of basic English course A.",
    allowDownload: true,
    category: "Certificaciones",
    contentHash: "hash",
    createdAt: "2026-07-11T00:00:00.000Z",
    description: "Certificación del Curso de Inglés Básico A.",
    detectedDate: null,
    detectedLanguage: "es",
    embeddingModel: null,
    embeddingsGeneratedAt: null,
    extractedText:
      "Certificación del Curso de Inglés Básico A otorgada a Jefferson Lopez.",
    extractedTextCharacterCount: 80,
    fileExtension: "pdf",
    fileSizeBytes: 604_000,
    fileType: "pdf",
    folderId: "cert-folder",
    id: "doc-1",
    isFavorite: false,
    lastAskedAt: null,
    metadataGeneratedAt: null,
    metadataModel: null,
    mimeType: "application/pdf",
    ocrModel: null,
    organizationId: "org-1",
    originalFileName: "english-certificate.pdf",
    originalFilePath: "org/doc/original.pdf",
    pages: 1,
    processedFilePath: null,
    processingError: null,
    processingStage: "ready",
    processingVersion: null,
    retryCount: 0,
    status: "ready",
    tags: ["ingles", "certificado"],
    thumbnailPath: null,
    title: "Certificación del Curso de Inglés Básico A",
    updatedAt: "2026-07-11T00:00:00.000Z",
    uploadedBy: "user-1",
    userNotes: null,
    visibility: "private",
    ...overrides,
  };
}

test("buildDocumentEvidenceText includes metadata and extracted content", () => {
  const evidence = buildDocumentEvidenceText(documentFixture({}));

  assert.match(evidence, /Title: Certificación del Curso de Inglés Básico A/);
  assert.match(evidence, /File type: pdf/);
  assert.match(evidence, /Size bytes: 604000/);
  assert.match(evidence, /Content:/);
  assert.match(evidence, /otorgada a Jefferson Lopez/);
});

test("scoreDocumentEvidence matches English certificate query against Spanish metadata", () => {
  const score = scoreDocumentEvidence(
    documentFixture({}),
    "Look for my English certificate.",
  );

  assert.ok(score >= 50);
});

test("retrieveDocumentsForQuestion returns metadata matched documents as evidence", () => {
  const certificate = documentFixture({});
  const unrelated = documentFixture({
    aiSummary: "Water bill",
    category: "Facturación",
    description: "Factura de agua",
    extractedText: "Factura de agua de julio.",
    id: "doc-2",
    originalFileName: "water-bill.pdf",
    tags: ["factura"],
    title: "Factura de agua",
  });

  const documents = retrieveDocumentsForQuestion({
    allDocuments: [unrelated, certificate],
    explicitDocuments: [],
    folders: [{ id: "cert-folder", name: "Certificaciones" }],
    question: "Look for my English certificate.",
  });

  assert.deepEqual(
    documents.map((document) => document.id),
    ["doc-1"],
  );
});

test("retrieveDocumentsForQuestion ignores weak vector documents when evidence has a strong match", () => {
  const certificate = documentFixture({});
  const birthCertificate = documentFixture({
    aiSummary: "Birth record for Jefferson Sabir López Mendoza.",
    category: "Identidad",
    description: "Acta de nacimiento de Jefferson Sabir López Mendoza.",
    extractedText: "Acta de nacimiento de Jefferson Sabir López Mendoza.",
    id: "doc-3",
    originalFileName: "acta-nacimiento.pdf",
    tags: ["acta", "nacimiento"],
    title: "Acta de nacimiento de Jefferson Sabir López Mendoza",
  });

  const documents = retrieveDocumentsForQuestion({
    allDocuments: [certificate, birthCertificate],
    explicitDocuments: [],
    folders: [{ id: "cert-folder", name: "Certificaciones" }],
    question: "Look for my English certificate.",
    vectorDocuments: [birthCertificate],
  });

  assert.deepEqual(
    documents.map((document) => document.id),
    ["doc-1"],
  );
});
