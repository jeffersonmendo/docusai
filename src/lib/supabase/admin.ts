import { createClient } from "@supabase/supabase-js";

import { getSupabaseSecretConfig } from "./env";

export function createAdminClient() {
  const config = getSupabaseSecretConfig();

  if (!config) {
    return null;
  }

  return createClient(config.url, config.key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
