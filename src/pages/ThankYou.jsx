import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { formatEUR, getOrders, refreshOrdersFromDB } from "../lib/store.js";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export default function ThankYou() {
  const q = useQuery();
  const id = String(q.get("order") || "").trim();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Best-effort: si Supabase est configuré, on warm les commandes (pour retrouver le détail).
    refreshOrdersFromDB().finally(() => setTick((x) => x + 1));
  }, []);

  const order = useMemo(() => {
    const list = getOrders();
    const arr = Array.isArray(list) ? list : [];
    if (!id) return arr[0] || null;
    return arr.find((o) => String(o?.id) === id) || null;
  }, [id, tick]);

  return (
    <div className="min-h-screen bg-black text-white font-cinzel tracking-wide antialiased">
      <header className="nv-header sticky top-0 z-30">
        <div className="mx-auto max-w-6xl px-4 py-3 md:px-6 md:py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img src="/assets/LOGO.png.png" alt="Night Vision" className="rounded glow-pulse h-10 w-10 md:h-12 md:w-12 shrink-0" />
            <span className="hidden sm:inline text-[10px] md:text-xs tracking-widest text-neutral-200 truncate">NIGHT VISION</span>
          </Link>
          <nav className="flex items-center gap-2 md:gap-4 text-[10px] md:text-xs text-neutral-300 flex-wrap justify-end">
            <Link to="/eshop" className="whitespace-nowrap hover:text-white rounded-lg border border-neutral-800 bg-neutral-950/30 px-3 py-1.5">ESHOP</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 md:px-6 py-12">
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-6">
          <div className="text-xl md:text-2xl font-semibold">Commande confirmée ✅</div>
          <div className="mt-2 text-sm text-white/75 normal-case">
            Merci ! Ta commande a bien été enregistrée.
          </div>

          {order ? (
            <div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-4">
              <div className="text-sm text-white/70">
                ID : <span className="font-mono text-white/90">{order.id}</span>
              </div>
              <div className="text-sm text-white/70 mt-1">
                Total : <span className="font-semibold text-white">{formatEUR(order.totalCents || 0)}</span>
              </div>
              <div className="text-xs text-white/50 mt-3 normal-case">
                * Version actuelle : paiement en mode démo (pas de transaction CB).
              </div>
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/eshop" className="px-4 py-2 rounded-xl bg-white text-black font-semibold hover:bg-white/90">
              Retour à l’eshop
            </Link>
            <Link to="/cgv" className="px-4 py-2 rounded-xl border border-white/15 hover:border-white/30 text-sm">
              Lire les CGV
            </Link>
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-900 bg-black py-10 text-center text-[10px] md:text-xs text-neutral-400 tracking-widest">
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 px-4">
          <Link className="hover:text-white" to="/mentions-legales">MENTIONS LÉGALES</Link>
          <span className="text-neutral-700">·</span>
          <Link className="hover:text-white" to="/confidentialite">CONFIDENTIALITÉ</Link>
          <span className="text-neutral-700">·</span>
          <Link className="hover:text-white" to="/cgv">CGV</Link>
        </div>
        <div className="mt-2">© NIGHT VISION</div>
      </footer>
    </div>
  );
}
