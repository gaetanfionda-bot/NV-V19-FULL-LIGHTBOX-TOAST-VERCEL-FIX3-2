import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { hasSupabaseConfig, supabase } from "../lib/supabaseClient.js";
import { clearAdminCache } from "../lib/adminCheck.js";

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = useMemo(() => (location.state && location.state.from) || "/admin", [location.state]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    const client = supabase();
    if (!client) return;
    client.auth.getSession().then(({ data }) => {
      if (data?.session) navigate("/admin", { replace: true });
    });
  }, [navigate]);

  async function login(e) {
    e.preventDefault();
    setError("");
    clearAdminCache();

    if (!hasSupabaseConfig()) {
      setError("Supabase n'est pas configuré (variables .env manquantes). ");
      return;
    }

    const client = supabase();
    if (!client) {
      setError("Supabase n'est pas configuré.");
      return;
    }

    setBusy(true);
    try {
      const { error: signInError } = await client.auth.signInWithPassword({
        email: String(email || "").trim(),
        password: String(password || ""),
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      navigate(from, { replace: true });
    } catch (e2) {
      setError(String(e2?.message || e2));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0b0b10] text-white">
      <header className="border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="font-semibold tracking-wide">
            NIGHT VISION
          </Link>
          <Link to="/eshop" className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25">
            Eshop
          </Link>
        </div>
      </header>

      <main className="py-10">
        <div className="max-w-md mx-auto px-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h1 className="text-2xl font-semibold tracking-wide">Admin</h1>
            <p className="text-sm text-white/60 mt-2">Connexion via Supabase Auth (email + mot de passe).</p>

            <form onSubmit={login} className="mt-5 space-y-3">
              <div>
                <label className="text-sm text-white/70">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25"
                  placeholder="admin@exemple.com"
                  autoComplete="email"
                  required
                />
              </div>

              <div>
                <label className="text-sm text-white/70">Mot de passe</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25"
                  placeholder="••••••••••"
                  autoComplete="current-password"
                  required
                />
              </div>

              {error && <div className="text-sm text-red-300">{error}</div>}

              <button
                type="submit"
                disabled={busy}
                className="w-full px-4 py-2 rounded-lg bg-white text-black font-medium hover:opacity-90 disabled:opacity-60"
              >
                {busy ? "Connexion…" : "Se connecter"}
              </button>

              <div className="text-xs text-white/40">
                * L'accès Admin est ensuite validé via une allowlist dans la table <code className="text-white/60">admin_users</code>.
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
