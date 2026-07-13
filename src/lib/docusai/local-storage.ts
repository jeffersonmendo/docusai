import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const dataRoot = () =>
  process.env.DOCUSAI_DATA_DIR || path.join(process.cwd(), ".data", "docusai");

export const getDocusaiDataRoot = () => dataRoot();

export const getDocusaiFilesRoot = () => path.join(dataRoot(), "files");

export async function ensureDocusaiStorage() {
  await mkdir(getDocusaiFilesRoot(), { recursive: true });
}

export async function saveDocumentFile(input: {
  organizationId: string;
  documentId: string;
  fileName: string;
  bytes: ArrayBuffer;
}) {
  await ensureDocusaiStorage();

  const safeFileName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
  const relativePath = path.join(
    input.organizationId,
    input.documentId,
    safeFileName,
  );
  const absolutePath = path.join(getDocusaiFilesRoot(), relativePath);

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, Buffer.from(input.bytes));

  return relativePath;
}

export async function readDocumentFile(relativePath: string) {
  const absolutePath = path.join(getDocusaiFilesRoot(), relativePath);
  return readFile(absolutePath);
}
