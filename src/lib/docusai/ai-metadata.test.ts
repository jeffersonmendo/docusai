import assert from "node:assert/strict";
import test from "node:test";

import { normalizeDocumentMetadataForTests } from "./ai";

test("document metadata keeps AI generated fields", () => {
  const metadata = normalizeDocumentMetadataForTests(
    {
      title: "Guía de contribución de Mart POS",
      description:
        "Documento con instrucciones para contribuir al repositorio privado Mart POS.",
      category: "Documentación",
      tags: ["contribución", "repositorio", "calidad"],
      summary:
        "Resume requisitos, configuración local, verificaciones de calidad y reglas para pull requests.",
      extractedText: "# Contributing\n\nThis is a private Mart POS repository.",
      pageTexts: [{ page: 1, text: "# Contributing" }],
    },
    "CONTRIBUTING",
  );

  assert.equal(metadata.title, "Guía de contribución de Mart POS");
  assert.equal(
    metadata.description,
    "Documento con instrucciones para contribuir al repositorio privado Mart POS.",
  );
  assert.equal(metadata.category, "Documentación");
  assert.deepEqual(metadata.tags, ["contribución", "repositorio", "calidad"]);
  assert.equal(
    metadata.summary,
    "Resume requisitos, configuración local, verificaciones de calidad y reglas para pull requests.",
  );
  assert.equal(
    metadata.extractedText,
    "# Contributing\n\nThis is a private Mart POS repository.",
  );
});

test("document metadata uses neutral fallbacks when AI fields are missing", () => {
  const metadata = normalizeDocumentMetadataForTests(
    {
      extractedText: "Contenido extraído del documento.",
    },
    "102093123801928039",
  );

  assert.equal(metadata.title, "Documento sin título");
  assert.equal(
    metadata.description,
    "Documento listo para consulta en DocusAI.",
  );
  assert.equal(metadata.summary, "Documento listo para consulta en DocusAI.");
  assert.equal(metadata.category, "General");
  assert.deepEqual(metadata.tags, []);
  assert.equal(metadata.extractedText, "Contenido extraído del documento.");
});

test("document metadata normalizes whitespace and tag limits without interpreting content", () => {
  const metadata = normalizeDocumentMetadataForTests(
    {
      title: "  Reporte   financiero   anual  ",
      description: "  Resumen   ejecutivo   del   año fiscal. ",
      category: "  Finanzas  ",
      tags: [" Finanzas ", "Anual", "", "  reporte  "],
      summary: " Resultados principales del periodo. ",
      extractedText: "# Raw markdown stays untouched",
    },
    "REPORT",
  );

  assert.equal(metadata.title, "Reporte financiero anual");
  assert.equal(metadata.description, "Resumen ejecutivo del año fiscal.");
  assert.equal(metadata.category, "Finanzas");
  assert.deepEqual(metadata.tags, ["finanzas", "anual", "reporte"]);
  assert.equal(metadata.summary, "Resultados principales del periodo.");
  assert.equal(metadata.extractedText, "# Raw markdown stays untouched");
});
