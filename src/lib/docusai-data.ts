export type MemberRole = "owner" | "admin" | "member" | "viewer";

export const currentOrganization = {
  id: "supabase-active-organization",
  name: "Organización activa",
  slug: "organizacion-activa",
  plan: "Supabase",
  storageUsed: "Calculado por Supabase",
  storageLimit: "Según plan",
  members: 1,
};

export const roles: Array<{ role: MemberRole; description: string }> = [
  { role: "owner", description: "Control total de la organización." },
  { role: "admin", description: "Gestiona documentos, miembros y enlaces." },
  { role: "member", description: "Sube documentos y usa el chat." },
  { role: "viewer", description: "Solo consulta y descarga si tiene permiso." },
];
