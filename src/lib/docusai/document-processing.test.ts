import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";

import {
  extractTextFromUpload,
  processUploadedDocument,
} from "./document-processing";

test("extractTextFromUpload extracts embedded text from digital PDFs", async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([600, 400]);

  page.drawText("Factura Electronica de Venta Colombia Cliente Total 12345", {
    x: 50,
    y: 300,
    size: 18,
    font,
  });

  const bytes = await pdf.save();
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const text = await extractTextFromUpload({
    bytes: buffer,
    fileName: "factura.pdf",
    mimeType: "application/pdf",
  });

  assert.match(text, /Factura Electronica de Venta Colombia/);
});

test("processUploadedDocument ignores empty placeholder page texts", async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([600, 400]);

  page.drawText("Contrato de Servicios Profesionales", {
    x: 50,
    y: 300,
    size: 18,
    font,
  });

  const bytes = await pdf.save();
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const file = new File([buffer], "contrato.pdf", { type: "application/pdf" });
  const processed = await processUploadedDocument(file, {
    pageTexts: [{ page: 1, text: "" }],
    pages: 1,
  });

  assert.match(processed.extractedText, /Contrato de Servicios Profesionales/);
  assert.deepEqual(processed.pageTexts, [
    { page: 1, text: processed.extractedText },
  ]);
});

test("extractTextFromUpload extracts shared and inline Excel cell text", async () => {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
      <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
    </Types>`,
  );
  zip.file("xl/workbook.xml", "<workbook />");
  zip.file(
    "xl/sharedStrings.xml",
    `<sst><si><t>Cliente Colombia</t></si><si><t>Total factura</t></si></sst>`,
  );
  zip.file(
    "xl/worksheets/sheet1.xml",
    `<worksheet><sheetData><row>
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
      <c r="C1" t="inlineStr"><is><t>Pago pendiente</t></is></c>
      <c r="D1"><v>12345</v></c>
    </row></sheetData></worksheet>`,
  );

  const bytes = await zip.generateAsync({ type: "uint8array" });
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const text = await extractTextFromUpload({
    bytes: buffer,
    fileName: "facturas.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  assert.match(text, /Cliente Colombia/);
  assert.match(text, /Total factura/);
  assert.match(text, /Pago pendiente/);
  assert.match(text, /12345/);
});
