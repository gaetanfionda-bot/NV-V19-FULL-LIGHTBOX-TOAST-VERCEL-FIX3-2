import { supabase } from "./supabaseClient.js";

// Client-side helper to know if the current authenticated user is allowed to access Admin.
// IMPORTANT: this only improves the UX. Real security must be enforced by Supabase RLS policies.

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

let _cache = {
  userId: null,
  isAdmin: false,
  checkedAt: 0,
  lastError: null,
};

export function clearAdminCache() {
  _cache = { userId: null, isAdmin: false, checkedAt: 0, lastError: null };
}

export async function getCurrentSession(client = supabase()) {
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data?.session || null;
  } catch {
    return null;
  }
}

export async function checkIsAdmin({ client = supabase(), force = false } = {}) {
  if (!client) return { ok: false, isAdmin: false, session: null, error: "Supabase non configuré." };

  const session = await getCurrentSession(client);
  const user = session?.user || null;
  if (!user) return { ok: true, isAdmin: false, session: null, error: null };

  const now = Date.now();
  if (!force && _cache.userId === user.id && now - _cache.checkedAt < CACHE_TTL_MS) {
    return { ok: true, isAdmin: _cache.isAdmin, session, error: _cache.lastError };
  }

  try {
    // Allowlist table: public.admin_users(user_id uuid primary key)
    // RLS should allow a logged-in user to check only their own row.
    const { data, error } = await client
      .from("admin_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    const isAdmin = !error && !!data?.user_id;

    _cache = {
      userId: user.id,
      isAdmin,
      checkedAt: now,
      lastError: error ? String(error.message || error) : null,
    };

    return { ok: true, isAdmin, session, error: _cache.lastError };
  } catch (e) {
    _cache = {
      userId: user.id,
      isAdmin: false,
      checkedAt: now,
      lastError: String(e?.message || e),
    };
    return { ok: true, isAdmin: false, session, error: _cache.lastError };
  }
}

export async function assertAdmin({ client = supabase(), force = false } = {}) {
  const r = await checkIsAdmin({ client, force });
  if (!r.session) return { ok: false, error: "Non connecté." };
  if (!r.isAdmin) return { ok: false, error: "Accès refusé (pas admin)." };
  return { ok: true };
}
