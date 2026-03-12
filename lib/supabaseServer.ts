import { createClient } from "@supabase/supabase-js";

export function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY; // preferred for admin writes
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  // If you don't have service role set yet, it will fall back to anon (reads may work, writes may not).
  const key = serviceRole && serviceRole.length > 0 ? serviceRole : anon;

  return createClient(url, key, {
    auth: { persistSession: false },
  });
}