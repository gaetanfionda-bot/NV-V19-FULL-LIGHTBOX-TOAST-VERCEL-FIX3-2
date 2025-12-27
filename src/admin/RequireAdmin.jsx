import React, { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { hasSupabaseConfig, supabase } from "../lib/supabaseClient.js";
import { checkIsAdmin, clearAdminCache } from "../lib/adminCheck.js";

export default function RequireAdmin({ children }) {
  const location = useLocation();
  const navigate = useNavigate();

  const [state, setState] = useState({
    loading: true,
    configured: true,
    session: null,
    isAdmin: false,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    const client = supabase();

    async function refresh(force = false) {
      if (!hasSupabaseConfig()) {
        if (!cancelled) {
          setState({
            loading: false,
            configured: false,
            session: null,
            isAdmin: false,
            error: "Supabase n'est pas configuré.",
          });
        }
        return;
      }

      const c = client || supabase();
      const r = await checkIsAdmin({ client: c, force });
      if (cancelled) return;
      setState({
        loading: false,
        configured: true,
        session: r.session,
        isAdmin: r.isAdmin,
        error: r.error,
      });
    }

    refresh(true);

    let sub;
    try {
      if (client) {
        const { data } = client.auth.onAuthStateChange(() => {
          clearAdminCache();
          refresh(true);
        });
        sub = data?.subscription;
      }
    } catch {
      // ignore
    }

    return () => {
      cancelled = true;
      try {
        sub?.unsubscribe();
      } catch {
        // ignore
      }
    };
  }, []);

  if (state.loading) {
    return (
      <div className="min-h-screen bg-[#0b0b10] text-white flex items-center justify-center">
        <div className="text-white/70">Chargement…</div>
      </div>
    );
  }

  if (!state.configured) {
    return (
      <div className="min-h-screen bg-[#0b0b10] text-white">
        <header className="border-b border-white/10">
          <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
            <Link to="/" className="font-semibold tracking-wide">NIGHT VISION</Link>
            <Link to="/eshop" className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25">Eshop</Link>
          </div>
        </header>
        <main className="py-10">
          <div className="max-w-xl mx-auto px-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
              <h1 className="text-2xl font-semibold">Admin</h1>
              <p className="text-white/60 mt-2">Supabase n'est pas configuré. Renseigne les variables <code className="text-white/70">VITE_SUPABASE_URL</code> et <code className="text-white/70">VITE_SUPABASE_ANON_KEY</code>.</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!state.session) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  if (!state.isAdmin) {
    async function logout() {
      try {
        const client = supabase();
        if (client) await client.auth.signOut();
      } catch {
        // ignore
      } finally {
        clearAdminCache();
        navigate("/", { replace: true });
      }
    }

    return (
      <div className="min-h-screen bg-[#0b0b10] text-white">
        <header className="border-b border-white/10">
          <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
            <Link to="/" className="font-semibold tracking-wide">NIGHT VISION</Link>
            <button onClick={logout} className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25">Se déconnecter</button>
          </div>
        </header>
        <main className="py-10">
          <div className="max-w-xl mx-auto px-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
              <h1 className="text-2xl font-semibold">Accès refusé</h1>
              <p className="text-white/60 mt-2">
                Ce compte est connecté, mais n'est pas autorisé en Admin. Ajoute son <code className="text-white/70">user_id</code> dans la table <code className="text-white/70">admin_users</code>.
              </p>
              {state.error && <div className="text-xs text-white/40 mt-3">Détail: {state.error}</div>}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return children;
}
