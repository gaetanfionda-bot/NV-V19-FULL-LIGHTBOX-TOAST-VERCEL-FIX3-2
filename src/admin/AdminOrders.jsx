import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  daysSince,
  formatEUR,
  getOrders,
  getProducts,
  refreshOrdersFromDB,
  refreshProductsFromDB,
  setOrderStatusInDB,
} from "../lib/store.js";

function StatusPill({ status }) {
  const s = String(status || "PENDING").toUpperCase();
  if (s === "SHIPPED") {
    return (
      <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 border border-emerald-400/20 text-emerald-200">
        ENVOYÉE
      </span>
    );
  }
  if (s === "PAID") {
    return (
      <span className="text-xs px-2 py-1 rounded bg-sky-500/15 border border-sky-400/20 text-sky-200">
        PAYÉE
      </span>
    );
  }
  if (s === "CANCELED" || s === "CANCELLED") {
    return (
      <span className="text-xs px-2 py-1 rounded bg-rose-500/15 border border-rose-400/20 text-rose-200">
        ANNULÉE
      </span>
    );
  }
  return (
    <span className="text-xs px-2 py-1 rounded bg-amber-500/15 border border-amber-400/20 text-amber-200">
      EN ATTENTE
    </span>
  );
}

function matchesQuery(order, q) {
  const needle = String(q || "").trim().toLowerCase();
  if (!needle) return true;

  const id = String(order?.id ?? "");
  const name = String(order?.customer?.name ?? "");
  const email = String(order?.customer?.email ?? "");
  const phone = String(order?.customer?.phone ?? "");
  const addr = String(order?.customer?.address ?? "");
  const note = String(order?.note ?? "");
  const refs = (order?.lines || []).map((l) => String(l?.productId || "") + " " + String(l?.name || "")).join(" ");

  const hay = `${id} ${name} ${email} ${phone} ${addr} ${note} ${refs}`.toLowerCase();
  return hay.includes(needle);
}

function StatusFilterButton({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={
        (active
          ? "bg-white text-black border-white "
          : "bg-transparent text-white border-white/15 hover:border-white/30 ") +
        "px-3 py-2 rounded-lg border text-sm font-semibold"
      }
    >
      {children}
    </button>
  );
}

export default function AdminOrders() {
  const [tick, setTick] = useState(0);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [q, setQ] = useState("");
  const [products, setProducts] = useState(() => getProducts());
  const [msg, setMsg] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const on = () => setTick((x) => x + 1);
    window.addEventListener("nv_orders_updated", on);
    // Warm DB orders (if configured) on entry.
    Promise.allSettled([refreshOrdersFromDB(), refreshProductsFromDB()]).finally(() => {
      setProducts(getProducts());
      setTick((x) => x + 1);
    });
    return () => window.removeEventListener("nv_orders_updated", on);
  }, []);

  const orders = useMemo(() => {
    const all = getOrders();
    const sorted = (Array.isArray(all) ? [...all] : []).sort((a, b) => {
      const ta = new Date(a?.createdAt || 0).getTime();
      const tb = new Date(b?.createdAt || 0).getTime();
      return tb - ta;
    });

    const s = String(statusFilter || "ALL").toUpperCase();
    const filteredByStatus = s === "ALL" ? sorted : sorted.filter((o) => String(o?.status || "PENDING").toUpperCase() === s);
    const filtered = filteredByStatus.filter((o) => matchesQuery(o, q));
    return filtered;
  }, [tick, statusFilter, q]);

  const counts = useMemo(() => {
    const all = getOrders();
    const list = Array.isArray(all) ? all : [];
    const norm = (v) => String(v || "PENDING").toUpperCase();
    const c = {
      ALL: list.length,
      PENDING: list.filter((o) => norm(o?.status) === "PENDING").length,
      PAID: list.filter((o) => norm(o?.status) === "PAID").length,
      SHIPPED: list.filter((o) => norm(o?.status) === "SHIPPED").length,
      CANCELED: list.filter((o) => norm(o?.status) === "CANCELED" || norm(o?.status) === "CANCELLED").length,
    };
    return c;
  }, [tick]);

  const productsByDbId = useMemo(() => {
    const m = new Map();
    for (const p of Array.isArray(products) ? products : []) {
      const k = Number(p?.dbId);
      if (Number.isFinite(k)) m.set(k, p);
    }
    return m;
  }, [products]);

  const productsById = useMemo(() => {
    const m = new Map();
    for (const p of Array.isArray(products) ? products : []) {
      const k = String(p?.id || "").trim();
      if (k) m.set(k, p);
    }
    return m;
  }, [products]);

  function resolveProductForLine(line) {
    if (!line) return null;
    const dbId = Number(line?.productDbId);
    if (Number.isFinite(dbId) && productsByDbId.has(dbId)) return productsByDbId.get(dbId);

    const pid = String(line?.productId || "").trim();
    if (pid && productsById.has(pid)) return productsById.get(pid);

    const pref = String(line?.productRef || "").trim();
    const needle = pref || pid;
    if (needle) {
      const list = Array.isArray(products) ? products : [];
      return list.find((p) => String(p?.id || "").startsWith(needle)) || null;
    }
    return null;
  }

  async function setStatus(id, status, { confirmText } = {}) {
    setMsg(null);
    if (confirmText) {
      const ok = window.confirm(confirmText);
      if (!ok) return;
    }
    setBusyId(id);
    try {
      const res = await setOrderStatusInDB(id, status);
      if (!res?.ok) throw new Error(res?.error || "Impossible de mettre à jour la commande");
      setTick((x) => x + 1);
    } catch (e) {
      setMsg({ type: "error", text: String(e?.message || e) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="flex items-start md:items-center justify-between gap-3 flex-col md:flex-row">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-wide">Commandes</h1>
          <div className="text-sm text-white/55 mt-1">
            Recherche par id, nom, email, téléphone, référence produit…
          </div>
        </div>
        <button
          onClick={async () => {
            setMsg(null);
            await Promise.allSettled([refreshOrdersFromDB(), refreshProductsFromDB()]);
            setProducts(getProducts());
            setTick((x) => x + 1);
          }}
          className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25"
        >
          Rafraîchir
        </button>
      </div>

      {msg ? (
        <div
          className={
            "mt-4 rounded-xl border p-4 text-sm " +
            (msg.type === "error"
              ? "border-rose-400/20 bg-rose-500/10 text-rose-100"
              : "border-emerald-400/20 bg-emerald-500/10 text-emerald-100")
          }
        >
          {msg.text}
        </div>
      ) : null}

      <div className="mt-5 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <StatusFilterButton active={statusFilter === "ALL"} onClick={() => setStatusFilter("ALL")}>Tous ({counts.ALL})</StatusFilterButton>
          <StatusFilterButton active={statusFilter === "PENDING"} onClick={() => setStatusFilter("PENDING")}>En attente ({counts.PENDING})</StatusFilterButton>
          <StatusFilterButton active={statusFilter === "PAID"} onClick={() => setStatusFilter("PAID")}>Payées ({counts.PAID})</StatusFilterButton>
          <StatusFilterButton active={statusFilter === "SHIPPED"} onClick={() => setStatusFilter("SHIPPED")}>Envoyées ({counts.SHIPPED})</StatusFilterButton>
          {counts.CANCELED > 0 ? (
            <StatusFilterButton active={statusFilter === "CANCELED"} onClick={() => setStatusFilter("CANCELED")}>Annulées ({counts.CANCELED})</StatusFilterButton>
          ) : null}
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher… (id, client, email, produit)"
            className="w-full md:max-w-xl px-3 py-2 rounded-lg border border-white/15 bg-black/20 outline-none focus:border-white/35"
          />
          <button
            onClick={() => setQ("")}
            className="px-3 py-2 rounded-lg border border-white/15 hover:border-white/30 text-sm"
          >
            Effacer
          </button>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {orders.map((o) => {
          const isBusy = busyId === o.id;
          const s = String(o.status || "PENDING").toUpperCase();
          const isPendingOld = s === "PENDING" && daysSince(o.createdAt) >= 2;

          return (
            <div key={o.id} className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(String(o.id)).catch(() => {});
                        setMsg({ type: "ok", text: "ID copié." });
                        setTimeout(() => setMsg(null), 900);
                      }}
                      className="font-mono px-2 py-1 rounded border border-white/10 hover:border-white/25 text-sm"
                      title="Copier l'ID"
                    >
                      {o.id}
                    </button>
                    <StatusPill status={o.status} />
                    {isPendingOld ? <span className="text-rose-300 text-xs">⚠ {daysSince(o.createdAt)} jours</span> : null}
                  </div>
                  <div className="text-sm text-white/60 mt-1 truncate">
                    {new Date(o.createdAt).toLocaleString()} — {o.customer?.name || "Client"}{" "}
                    {o.customer?.email ? <span className="text-white/40">({o.customer.email})</span> : null}
                  </div>
                  {(o.customer?.phone || o.customer?.address) && (
                    <div className="text-sm text-white/55 mt-1 space-y-1">
                      {o.customer?.phone ? (
                        <div>
                          <span className="text-white/40">Téléphone :</span> {o.customer.phone}
                        </div>
                      ) : null}
                      {o.customer?.address ? (
                        <div className="break-words">
                          <span className="text-white/40">Adresse :</span> {o.customer.address}
                        </div>
                      ) : null}
                    </div>
                  )}
                  {o.note ? <div className="text-sm text-white/50 mt-2">Note : {o.note}</div> : null}
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xl font-semibold">{formatEUR(o.totalCents || 0)}</div>
                  <div className="text-sm text-white/55 mt-1 space-y-0.5">
                    <div>
                      <span className="text-white/40">Sous-total :</span> {formatEUR(o.subtotalCents || 0)}
                    </div>
                    <div>
                      <span className="text-white/40">Livraison :</span>{" "}
                      {(o.shippingCents || 0) === 0 ? (
                        <span className="text-emerald-200">Offerte</span>
                      ) : (
                        formatEUR(o.shippingCents || 0)
                      )}
                    </div>
                  </div>
                  <div className="text-sm text-white/50 mt-1">{o.lines?.length || 0} ligne(s)</div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2 items-center justify-end">
                {(s === "PAID" || s === "SHIPPED") ? (
                  <Link
                    to={`/admin/invoice/${o.id}`}
                    className="px-3 py-2 rounded-lg border border-white/15 hover:border-white/30 text-sm"
                    title={o.invoiceIssuedAt ? `Facture éditée le ${new Date(o.invoiceIssuedAt).toLocaleDateString()}` : "Ouvrir la facture"}
                  >
                    Facture{o.invoiceIssuedAt ? " ✓" : ""}
                  </Link>
                ) : (
                  <span
                    className="px-3 py-2 rounded-lg border border-white/10 text-sm opacity-50 cursor-not-allowed"
                    title="Facture disponible une fois la commande payée ou expédiée"
                  >
                    Facture
                  </span>
                )}
                <div className="flex flex-wrap gap-2 justify-end">
                  <button
                    disabled={isBusy}
                    onClick={() => setStatus(o.id, "PENDING")}
                    className={
                      "px-3 py-2 rounded-lg border text-sm " +
                      (s === "PENDING" ? "border-white/35" : "border-white/15 hover:border-white/30") +
                      (isBusy ? " opacity-60 pointer-events-none" : "")
                    }
                  >
                    En attente
                  </button>
                  <button
                    disabled={isBusy}
                    onClick={() =>
                      setStatus(o.id, "PAID", {
                        confirmText: "Marquer cette commande comme PAYÉE ? (cela peut déclencher le décrément de stock)",
                      })
                    }
                    className={
                      "px-3 py-2 rounded-lg border text-sm " +
                      (s === "PAID" ? "border-sky-300/50 bg-sky-500/10" : "border-white/15 hover:border-white/30") +
                      (isBusy ? " opacity-60 pointer-events-none" : "")
                    }
                  >
                    Payée
                  </button>
                  <button
                    disabled={isBusy}
                    onClick={() =>
                      setStatus(o.id, "SHIPPED", {
                        confirmText: "Marquer cette commande comme ENVOYÉE ?",
                      })
                    }
                    className={
                      "px-3 py-2 rounded-lg border text-sm " +
                      (s === "SHIPPED" ? "border-emerald-300/50 bg-emerald-500/10" : "border-white/15 hover:border-white/30") +
                      (isBusy ? " opacity-60 pointer-events-none" : "")
                    }
                  >
                    Envoyée
                  </button>
                  <button
                    disabled={isBusy}
                    onClick={() =>
                      setStatus(o.id, "CANCELED", {
                        confirmText: "Annuler cette commande ? (aucun stock n'est recrédité automatiquement)",
                      })
                    }
                    className={
                      "px-3 py-2 rounded-lg border text-sm border-rose-400/25 hover:border-rose-300/50 text-rose-100" +
                      (isBusy ? " opacity-60 pointer-events-none" : "")
                    }
                  >
                    Annuler
                  </button>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-white/10 overflow-hidden">
                <div className="grid grid-cols-[56px,1fr,70px,110px] bg-white/5 text-sm text-white/70 px-3 py-2">
                  <div>Photo</div>
                  <div>Produit</div>
                  <div className="text-right">Qté</div>
                  <div className="text-right">Total</div>
                </div>
                <div className="divide-y divide-white/10">
                  {(o.lines || []).map((l, idx) => {
                    const prod = resolveProductForLine(l);
                    const img = prod?.image || (Array.isArray(prod?.images) ? prod.images[0] : null);
                    const ref = prod?.id || l.productRef || l.productId || "";
                    const name = prod?.name || l.name || "Produit";
                    const totalCents = l.lineTotalCents || 0;
                    return (
                      <div key={idx} className="grid grid-cols-[56px,1fr,70px,110px] items-center gap-2 px-3 py-2 text-sm">
                        <div className="h-12 w-12 rounded-md border border-white/10 bg-black/30 overflow-hidden flex items-center justify-center">
                          {img ? (
                            <img src={img} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-[10px] text-white/50">NO IMG</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium truncate">{name}</div>
                          {ref ? <div className="text-xs text-white/50 font-mono truncate">{ref}</div> : null}
                        </div>
                        <div className="text-right text-white/70">{l.qty}</div>
                        <div className="text-right">{formatEUR(totalCents)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}

        {orders.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-white/60">
            Aucune commande pour ce filtre.
          </div>
        )}
      </div>
    </div>
  );
}
