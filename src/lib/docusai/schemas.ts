import { z } from "zod";

export const documentStatusSchema = z.enum([
  "uploading",
  "processing",
  "ready",
  "failed",
]);

export const documentVisibilitySchema = z.enum([
  "private",
  "organization",
  "public",
  "link",
]);

export const documentProcessingStageSchema = z.enum([
  "uploaded",
  "text_extracting",
  "ocr_running",
  "thumbnail_created",
  "text_extracted",
  "metadata_generating",
  "metadata_generated",
  "embeddings_generating",
  "embeddings_generated",
  "folder_assigning",
  "folder_assigned",
  "ready",
  "failed",
]);

export const documentFileTypeSchema = z.enum([
  "pdf",
  "word",
  "excel",
  "powerpoint",
  "text",
  "markdown",
  "csv",
  "rtf",
  "image",
]);

export const documentSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  folderId: z.string().nullable(),
  uploadedBy: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  status: documentStatusSchema,
  visibility: documentVisibilitySchema,
  fileType: documentFileTypeSchema,
  originalFileName: z.string().nullable().optional(),
  originalFilePath: z.string(),
  processedFilePath: z.string().nullable(),
  thumbnailPath: z.string().nullable(),
  mimeType: z.string().nullable().optional(),
  fileExtension: z.string().nullable().optional(),
  fileSizeBytes: z.number().int().nonnegative().nullable().optional(),
  contentHash: z.string().nullable().optional(),
  detectedLanguage: z.string().nullable().optional(),
  userNotes: z.string().nullable().optional(),
  extractedText: z.string(),
  extractedTextCharacterCount: z.number().int().nonnegative().optional(),
  aiSummary: z.string(),
  aiContext: z.string().nullable().optional(),
  detectedDate: z.string().nullable(),
  allowDownload: z.boolean(),
  isFavorite: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastOpenedAt: z.string().nullable().optional(),
  lastAskedAt: z.string().nullable().optional(),
  processingVersion: z.string().nullable().optional(),
  ocrModel: z.string().nullable().optional(),
  metadataModel: z.string().nullable().optional(),
  embeddingModel: z.string().nullable().optional(),
  pages: z.number().int().positive(),
  processingError: z.string().nullable().optional(),
  processingInstructions: z.record(z.string(), z.unknown()).optional(),
  processingStage: documentProcessingStageSchema.optional(),
  retryCount: z.number().int().nonnegative().optional(),
  processingStartedAt: z.string().nullable().optional(),
  metadataGeneratedAt: z.string().nullable().optional(),
  embeddingsGeneratedAt: z.string().nullable().optional(),
});

export const chatMessageSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  organizationId: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: z.string(),
  references: z.array(
    z.object({
      documentId: z.string(),
      page: z.number().int().positive(),
      relevanceScore: z.number().min(0).max(1),
    }),
  ),
});

export const chatSessionSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  title: z.string(),
  description: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  messageCount: z.number().int().nonnegative(),
  lastMessageContent: z.string().nullable(),
  documents: z.array(documentSchema),
});

export const sidebarChatSessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  documentsCount: z.number().int().nonnegative(),
});

export const sidebarFavoriteDocumentSchema = z.object({
  id: z.string(),
  folderId: z.string().nullable(),
  title: z.string(),
  category: z.string().nullable(),
  detectedDate: z.string().nullable(),
  fileType: documentFileTypeSchema,
  isFavorite: z.boolean(),
});

export const sidebarRecentDocumentSchema = z.object({
  id: z.string(),
  folderId: z.string().nullable(),
  title: z.string(),
  category: z.string().nullable(),
  detectedDate: z.string().nullable(),
  fileType: documentFileTypeSchema,
  status: documentStatusSchema,
  processingStage: documentProcessingStageSchema.optional(),
});

export const uploadDocumentInputSchema = z.object({
  organizationId: z.string().min(1),
  uploadedBy: z.string().min(1).default("demo-user"),
  fileName: z.string().min(1),
  fileType: documentFileTypeSchema,
  mimeType: z.string().min(1),
  size: z.number().int().nonnegative(),
  extractedText: z.string().optional(),
  originalFilePath: z.string().optional(),
});

export const askDocumentsInputSchema = z.object({
  organizationId: z.string().min(1),
  sessionId: z.string().min(1).default("demo-session"),
  question: z.string().min(1),
});

export const documentCodeSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  documentId: z.string(),
  pageNumber: z.number().int().positive(),
  format: z.string(),
  kind: z.string(),
  rawValue: z.string(),
  boundingBox: z.record(z.string(), z.unknown()).nullable().optional(),
  confidence: z.number().nullable().optional(),
  imagePath: z.string().nullable().optional(),
  createdAt: z.string(),
});

export type DocusDocumentRecord = z.infer<typeof documentSchema>;
export type DocusDocumentCode = z.infer<typeof documentCodeSchema>;
export type DocusChatMessage = z.infer<typeof chatMessageSchema>;
export type DocusChatSession = z.infer<typeof chatSessionSchema>;
export type DocusSidebarChatSession = z.infer<typeof sidebarChatSessionSchema>;
export type DocusSidebarFavoriteDocument = z.infer<
  typeof sidebarFavoriteDocumentSchema
>;
export type DocusSidebarRecentDocument = z.infer<
  typeof sidebarRecentDocumentSchema
>;
export type UploadDocumentInput = z.infer<typeof uploadDocumentInputSchema>;
export type AskDocumentsInput = z.infer<typeof askDocumentsInputSchema>;
