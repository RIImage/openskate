import "server-only";

import { isDemoMode } from "@/lib/env";
import { demoRepo } from "@/lib/repo-demo";
import { createSupabaseRepo } from "@/lib/repo-supabase";
import type { Repo } from "@/lib/repo-types";

export async function getRepo(): Promise<Repo> {
  if (isDemoMode()) return demoRepo;
  return createSupabaseRepo();
}

export { RepoError } from "@/lib/repo-types";
export type { Repo } from "@/lib/repo-types";
