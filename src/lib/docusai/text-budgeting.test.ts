import assert from "node:assert/strict";
import test from "node:test";

import { buildEmbeddingChunks, buildMetadataEvidence } from "./text-budgeting";

test("buildMetadataEvidence samples beginning middle and end within budget", () => {
  const text = Array.from({ length: 200 }, (_, index) => `line-${index}`).join(
    "\n",
  );
  const evidence = buildMetadataEvidence({ text, maxCharacters: 300 });

  assert.ok(evidence.length <= 300);
  assert.match(evidence, /Inicio/);
  assert.match(evidence, /Medio/);
  assert.match(evidence, /Final/);
  assert.match(evidence, /line-0/);
  assert.match(evidence, /line-199/);
});

test("buildMetadataEvidence includes user context without exceeding budget", () => {
  const evidence = buildMetadataEvidence({
    text: "contenido ".repeat(100),
    userContext: "Contrato firmado por el cliente principal.",
    maxCharacters: 180,
  });

  assert.ok(evidence.length <= 180);
  assert.match(evidence, /Contexto del usuario/);
  assert.match(evidence, /Contrato firmado/);
});

test("buildEmbeddingChunks splits oversized page text with document limits", () => {
  const chunks = buildEmbeddingChunks({
    pageTexts: [
      { page: 1, text: "a".repeat(120) },
      { page: 2, text: "b".repeat(120) },
    ],
    maxChunkCharacters: 50,
    maxChunks: 3,
    maxTotalCharacters: 130,
  });

  assert.equal(chunks.length, 3);
  assert.deepEqual(
    chunks.map((chunk) => chunk.page),
    [1, 1, 1],
  );
  assert.ok(chunks.every((chunk) => chunk.text.length <= 50));
  assert.ok(chunks.reduce((sum, chunk) => sum + chunk.text.length, 0) <= 130);
});
