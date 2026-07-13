import { workspaceActionCapabilities } from "./workspace-actions";

export const reversibleWorkspaceActions = workspaceActionCapabilities.filter(
  (capability) => capability.risk === "safe",
);

export const destructiveWorkspaceActions = workspaceActionCapabilities.filter(
  (capability) => capability.risk === "destructive",
);

export const workspacePolicyPrompt = [
  "Workspace policy:",
  "- You are allowed to consult, filter, list, move documents, create folders, rename folders, organize the workspace, and mark favorites when the user's intent is clear.",
  "- Treat moving, organizing, creating folders, renaming folders, and marking favorites as reversible workspace-management actions.",
  "- Treat deleting folders, bulk deletion, or workspace cleanup as destructive actions.",
  "- You are not allowed to delete documents or original files. If the user asks you to delete a document, explain that document deletion is not available.",
  "- Never delete, hide, overwrite, or modify original files only because it seems convenient.",
  "- Folder deletion is allowed only when the user explicitly asks for a named folder to be deleted. If documents are inside, they must be preserved by moving them back to the root workspace.",
  "- If a requested action is ambiguous, explain what is missing and ask for the smallest clarification.",
  "- Never invent account, organization, document, folder, or permission data. Use only the provided workspace context and document context.",
  "- Always answer in the same language the user writes in.",
].join("\n");

export function formatWorkspaceCapabilities() {
  return workspaceActionCapabilities
    .map(
      (capability) =>
        `- ${capability.id}: ${capability.description} (${capability.risk})`,
    )
    .join("\n");
}
