import assert from "node:assert/strict";
import test from "node:test";

import { buildDocumentDownloadFileName } from "./document-download-name";

test("buildDocumentDownloadFileName creates an ASCII slug from the document title", () => {
  assert.equal(
    buildDocumentDownloadFileName({
      title: "Factura Energía Júlio 2026",
      fileType: "pdf",
    }),
    "factura-energia-julio-2026.pdf",
  );
});

test("buildDocumentDownloadFileName does not duplicate an extension already present in the title", () => {
  assert.equal(
    buildDocumentDownloadFileName({
      title: "Contrato firmado.pdf",
      fileType: "pdf",
    }),
    "contrato-firmado.pdf",
  );
});

test("buildDocumentDownloadFileName improves generic camera names with metadata", () => {
  assert.equal(
    buildDocumentDownloadFileName({
      title: "IMG_3928",
      fileType: "image",
      category: "Facturación",
      detectedDate: "2026-06-12",
    }),
    "facturacion-2026-06-12.jpg",
  );
});

test("buildDocumentDownloadFileName falls back to a DocusAI name when title has no usable words", () => {
  assert.equal(
    buildDocumentDownloadFileName({ title: "---", fileType: "word" }),
    "documento-docusai.docx",
  );
});
