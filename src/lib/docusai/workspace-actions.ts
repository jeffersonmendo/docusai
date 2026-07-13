export type WorkspaceActionRisk = "safe" | "destructive";

export type WorkspaceActionCapability = {
  description: string;
  id:
    | "consult"
    | "filter"
    | "list"
    | "move-documents"
    | "create-folders"
    | "rename-folders"
    | "organize-workspace"
    | "favorite-documents"
    | "delete-folders";
  risk: WorkspaceActionRisk;
};

export const workspaceActionCapabilities: WorkspaceActionCapability[] = [
  {
    id: "consult",
    description: "Consult and explain documents in the workspace.",
    risk: "safe",
  },
  {
    id: "filter",
    description:
      "Filter documents by file type, status, category, folder, tags, favorites, text, and size.",
    risk: "safe",
  },
  {
    id: "list",
    description:
      "List documents, folders, favorites, recent documents, and documents with errors or in progress.",
    risk: "safe",
  },
  {
    id: "move-documents",
    description: "Move selected documents to a clearly identified folder.",
    risk: "safe",
  },
  {
    id: "create-folders",
    description: "Create folders when the requested folder name is clear.",
    risk: "safe",
  },
  {
    id: "rename-folders",
    description:
      "Rename folders when the source and destination names are clear.",
    risk: "safe",
  },
  {
    id: "organize-workspace",
    description:
      "Organize unfiled documents into stable folders based on content and metadata.",
    risk: "safe",
  },
  {
    id: "favorite-documents",
    description: "Mark selected documents as favorites.",
    risk: "safe",
  },
  {
    id: "delete-folders",
    description:
      "Delete folders only after an explicit request; documents must be preserved by moving them to the root workspace.",
    risk: "destructive",
  },
];
