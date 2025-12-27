import { createClient } from "@supabase/supabase-js";

let _client = null;

function getConfig() {
  // Prefer Vite env if present, else fallback to runtime-config.js
  const envUrl =
    (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_URL) || "";
  const envKey =
    (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_ANON_KEY) || "";

  const rtUrl = (typeof window !== "undefined" && window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url) || "";
  const rtKey =
    (typeof window !== "undefined" && window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.anonKey) || "";

  // Guard: a placeholder .env like "https:......" breaks createClient().
  const isValidHttpUrl = (v) => typeof v === "string" && /^https?:\/\//i.test(v.trim());
  const isPlaceholder = (v) => typeof v === "string" && /\.\.\./.test(v);

  const url = isValidHttpUrl(envUrl) && !isPlaceholder(envUrl) ? envUrl : rtUrl;
  const anonKey = envKey && !isPlaceholder(envKey) ? envKey : rtKey;

  return { url: String(url || "").trim(), anonKey: String(anonKey || "").trim() };
}

export function hasSupabaseConfig() {
  const { url, anonKey } = getConfig();
  return Boolean(url && anonKey);
}

export function supabaseWithHeaders(headers = {}) {
  const { url, anonKey } = getConfig();
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, { global: { headers } });
}

export function supabase() {
  if (_client) return _client;
  const { url, anonKey } = getConfig();
  if (!url || !anonKey) return null;
  _client = createClient(url, anonKey);
  return _client;
}
