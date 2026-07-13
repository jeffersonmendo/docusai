import assert from "node:assert/strict";
import test from "node:test";

import {
  ASSIGNABLE_DOCUMENT_STATUSES,
  chooseFolderAssignment,
  documentIdsForFolderAssignment,
  similarUnfiledDocumentIds,
  stableFolderNameForDocument,
} from "./folder-assignment";

test("smart-folder queries only use valid assignable document statuses", () => {
  assert.deepEqual(ASSIGNABLE_DOCUMENT_STATUSES, ["processing", "ready"]);
  assert.equal(
    (ASSIGNABLE_DOCUMENT_STATUSES as readonly string[]).includes("deleted"),
    false,
  );
});

test("always assigns the document currently being processed", () => {
  assert.deepEqual(
    documentIdsForFolderAssignment({
      currentDocumentId: "doc-current",
      targetFolderName: "Facturación",
      documents: [
        {
          id: "doc-current",
          folderId: null,
          title: "Factura actual",
          category: "Facturación",
        },
        {
          id: "doc-similar",
          folderId: null,
          title: "Recibo anterior",
          category: "Facturación",
        },
      ],
    }),
    ["doc-current", "doc-similar"],
  );
});

test("uses the AI category instead of regex keyword rules", () => {
  assert.equal(
    stableFolderNameForDocument({
      title: "Factura de venta ACME enero",
      category: "Facturación",
      tags: ["factura", "cliente"],
    }),
    "Facturación",
  );
});

test("reuses compatible existing folders before creating new ones", () => {
  const decision = chooseFolderAssignment({
    title: "Recibo de internet",
    category: "Facturación",
    existingFolders: [{ id: "folder-1", name: "Facturación" }],
  });

  assert.deepEqual(decision, {
    kind: "reuse",
    folderId: "folder-1",
    folderName: "Facturación",
    reason: "Se reutiliza la carpeta existente compatible con Facturación.",
  });
});

test("does not create automatic folders for generic metadata", () => {
  const decision = chooseFolderAssignment({
    title: "Documento escaneado",
    category: "General",
    existingFolders: [],
  });

  assert.equal(decision.kind, "none");
});

test("groups similar unfiled documents without moving user-filed documents", () => {
  assert.deepEqual(
    similarUnfiledDocumentIds({
      currentDocumentId: "doc-1",
      targetFolderName: "Facturación",
      documents: [
        {
          id: "doc-1",
          folderId: null,
          title: "Factura actual",
          category: "Facturación",
          tags: ["factura"],
        },
        {
          id: "doc-2",
          folderId: null,
          title: "Recibo anterior",
          category: "Facturación",
          tags: ["recibo"],
        },
        {
          id: "doc-3",
          folderId: "manual-folder",
          title: "Factura archivada manualmente",
          category: "Facturación",
          tags: ["factura"],
        },
        {
          id: "doc-4",
          folderId: null,
          title: "Contrato proveedor",
          category: "Legal",
          tags: ["contrato"],
        },
      ],
    }),
    ["doc-2"],
  );
});
