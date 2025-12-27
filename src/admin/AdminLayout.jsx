import React from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient.js";
import { clearAdminCache } from "../lib/adminCheck.js";

function Item({ to, children }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        `px-3 py-2 rounded-lg text-sm border ${
          isActive ? "border-white/40 bg-white/10" : "border-white/10 hover:border-white/25"
        }`
      }
    >
      {children}
    </NavLink>
  );
}

export default function AdminLayout() {
  const navigate = useNavigate();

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
          <div className="flex items-center gap-3">
            <Link to="/" className="font-semibold tracking-wide">
              NIGHT VISION
            </Link>
            <span className="text-white/30">/</span>
            <span className="text-white/70">Admin</span>
          </div>

          <nav className="flex items-center gap-2 flex-wrap justify-end">
            <Item to="/admin">Dashboard</Item>
            <Item to="/admin/orders">Commandes</Item>
            <Item to="/admin/products">Produits</Item>

            <Link to="/eshop" className="px-3 py-2 rounded-lg text-sm border border-white/10 hover:border-white/25">
              Eshop
            </Link>

            <button
              onClick={logout}
              className="px-3 py-2 rounded-lg text-sm border border-white/10 hover:border-white/25 text-white/80"
              title="Se déconnecter"
            >
              Déconnexion
            </button>
          </nav>
        </div>
      </header>

      <main className="py-8">
        <div className="max-w-6xl mx-auto px-4">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
