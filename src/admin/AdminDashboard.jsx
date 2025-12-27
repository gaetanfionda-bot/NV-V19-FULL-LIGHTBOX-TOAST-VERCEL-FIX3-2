import React, { useMemo, useState } from "react";
import { daysSince, formatEUR, getOrders, getProducts } from "../lib/store.js";

function Card({ title, value, sub }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="text-sm text-white/60">{title}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
      {sub && <div className="text-sm text-white/50 mt-1">{sub}</div>}
    </div>
  );
}

export default function AdminDashboard() {
  const [tick, setTick] = useState(0);

  const { products, orders, pending, late, revenue30 } = useMemo(() => {
    const products = getProducts();
    const orders = getOrders();
    const pending = orders.filter((o) => o.status === "PENDING");
    const late = pending.filter((o) => daysSince(o.createdAt) >= 2);
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const revenue30 = orders
      .filter((o) => new Date(o.createdAt).getTime() >= cutoff)
      .reduce((s, o) => s + (o.totalCents || 0), 0);

    return { products, orders, pending, late, revenue30 };
  }, [tick]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-wide">Dashboard</h1>
        <button
          onClick={() => setTick((x) => x + 1)}
          className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25"
        >
          Rafraîchir
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        <Card title="Produits" value={products.length} />
        <Card title="Commandes (total)" value={orders.length} />
        <Card title="Commandes en attente" value={pending.length} />
        <Card
          title="Alertes > 2 jours"
          value={late.length}
          sub={late.length ? "À traiter en priorité" : "RAS"}
        />
      </div>

      <div className="mt-6 grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between">
            <div className="font-semibold">Dernières commandes</div>
            <div className="text-sm text-white/50">Démo localStorage</div>
          </div>

          <div className="mt-3 divide-y divide-white/10">
            {orders.slice(0, 6).map((o) => (
              <div key={o.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">
                    {o.id}{" "}
                    {o.status === "PENDING" && (
                      <span className="ml-2 text-xs px-2 py-1 rounded bg-amber-500/15 border border-amber-400/20 text-amber-200">
                        EN ATTENTE
                      </span>
                    )}
                    {o.status === "SHIPPED" && (
                      <span className="ml-2 text-xs px-2 py-1 rounded bg-emerald-500/15 border border-emerald-400/20 text-emerald-200">
                        ENVOYÉE
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-white/60">
                    {new Date(o.createdAt).toLocaleString()}
                    {daysSince(o.createdAt) >= 2 && o.status === "PENDING" ? (
                      <span className="ml-2 text-rose-300">⚠ {daysSince(o.createdAt)} jours</span>
                    ) : null}
                  </div>
                </div>
                <div className="font-semibold whitespace-nowrap">{formatEUR(o.totalCents || 0)}</div>
              </div>
            ))}

            {orders.length === 0 && <div className="py-6 text-white/60">Aucune commande pour l’instant.</div>}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="font-semibold">Ventes (30 jours)</div>
          <div className="text-3xl font-semibold mt-2">{formatEUR(revenue30)}</div>
          <div className="text-sm text-white/50 mt-2">
            Tu peux tester en créant une commande dans <span className="underline">/eshop</span>.
          </div>

          <div className="mt-5 text-sm text-white/60">
            Prochaine étape (si tu veux) : brancher une vraie DB + auth admin.
          </div>
        </div>
      </div>
    </div>
  );
}
