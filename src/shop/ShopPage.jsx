import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  addToCart,
  clearCart,
  createOrder,
  calcShippingCents,
  createOrderInDB,
  formatEUR,
  getCart,
  getProducts,
  updateCartQty,
} from "../lib/store.js";

function normalizeDataUrl(src) {
  if (!src || typeof src !== "string") return "";
  const m = src.match(/^data:image\/([a-zA-Z0-9.+-]+);base64,(.*)$/);
  if (!m) return src;

  const declared = String(m[1] || "").toLowerCase();
  const b64 = String(m[2] || "");
  const head = b64.slice(0, 12);

  let real = declared;
  if (head.startsWith("iVBORw0KGgo")) real = "png";
  else if (head.startsWith("/9j/")) real = "jpeg";
  else if (head.startsWith("R0lGOD")) real = "gif";
  else if (head.startsWith("UklGR")) real = "webp";
  else if (head.startsWith("PHN2Zy")) real = "svg+xml";

  if (real !== declared) return `data:image/${real};base64,${b64}`;
  return src;
}

function getProductImage(p) {
  const candidate =
    p?.image ||
    p?.image_url ||
    (Array.isArray(p?.images) && p.images.length ? p.images[0] : "") ||
    "";
  return normalizeDataUrl(candidate);
}

function Section({ title, children, right }) {
  return (
    <div className="max-w-6xl mx-auto px-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-wide">{title}</h1>
        {right}
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function ProductImageBox({ src, label }) {
  const [broken, setBroken] = useState(false);

  return (
    <div className="h-52 md:h-56 relative overflow-hidden bg-black/30">
      {!src || broken ? (
        <div className="absolute inset-0 grid place-items-center text-white/35 text-sm px-3 text-center">
          {label || "Produit"}
        </div>
      ) : (
        <img
          src={src}
          alt=""
          className="absolute inset-0 w-full h-full object-cover scale-[1.2] transition duration-700 ease-out group-hover:scale-[1.25] group-hover:brightness-110"
          onError={() => setBroken(true)}
        />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
      <div className="absolute bottom-2 left-3 text-xs uppercase tracking-[0.22em] text-white/70">
        {label || ""}
      </div>
    </div>
  );
}


function NeonBandeau() {
  return (
    <div className="nv-bandeau-wrap" aria-hidden="true">
      <div className="nv-bandeau" />
    </div>
  );
}

export default function ShopPage() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({ items: [] });
  const [openCart, setOpenCart] = useState(false);
  const [uiMsg, setUiMsg] = useState("");
  const cartItems = Array.isArray(cart?.items) ? cart.items : [];
  const [customer, setCustomer] = useState({ name: "", email: "", phone: "", address: "" });
  const [note, setNote] = useState("");
  const [lastOrder, setLastOrder] = useState(null);
  const [acceptCgv, setAcceptCgv] = useState(false);

  const flashT = useRef(null);

  function flash(msg) {
    setUiMsg(String(msg || ""));
    if (!msg) return;
    window.clearTimeout(flashT.current);
    flashT.current = window.setTimeout(() => setUiMsg(""), 2600);
  }

  useEffect(() => {
    const refresh = () => setProducts(getProducts().filter((p) => p.active !== false));
    refresh();
    setCart(getCart());
    window.addEventListener("nv_products_updated", refresh);
    return () => window.removeEventListener("nv_products_updated", refresh);
  }, []);

  const cartCount = cartItems.reduce((s, i) => s + i.qty, 0);

  const lines = useMemo(() => {
    return cartItems
      .map((i) => {
        const p = products.find((x) => x.id === i.productId);
        if (!p) return null;
        return { ...i, p, lineTotal: p.priceCents * i.qty };
      })
      .filter(Boolean);
  }, [cart, products]);

  const subtotalCents = lines.reduce((s, l) => s + l.lineTotal, 0);
  const shippingCents = calcShippingCents(cartCount);
  const totalCents = subtotalCents + shippingCents;

  function onAdd(productId) {
    const p = products.find((x) => x.id === productId);
    if (!p) return;

    const existing = cartItems.find((i) => i.productId === productId);
    const curQty = existing ? Number(existing.qty || 0) : 0;
    const max = Math.max(0, Math.floor(Number(p.stock) || 0));

    if (max <= 0) {
      flash("Rupture de stock.");
      return;
    }
    if (curQty >= max) {
      flash(`Stock max atteint (${max}).`);
      return;
    }

    const next = addToCart(productId, 1);
    setCart(next);
  }

  function onQty(productId, qty) {
    const p = products.find((x) => x.id === productId);
    const max = p ? Math.max(0, Math.floor(Number(p.stock) || 0)) : 0;
    const desired = Math.max(0, Math.floor(Number(qty) || 0));

    if (max <= 0 && desired > 0) {
      flash("Rupture de stock.");
    } else if (desired > max && max > 0) {
      flash(`Stock limité à ${max}.`);
    }

    const next = updateCartQty(productId, desired);
    setCart(next);
  }

  async function onCheckout() {
    if (!acceptCgv) {
      flash("Merci d'accepter les CGV pour continuer.");
      return;
    }
    // Front guard: si un produit n'a plus assez de stock, on bloque AVANT de créer la commande.
    const issues = lines
      .map((l) => {
        const max = Math.max(0, Math.floor(Number(l?.p?.stock) || 0));
        if (max <= 0) return `${l?.p?.name || l.productId} : rupture`;
        if (Number(l.qty || 0) > max) return `${l?.p?.name || l.productId} : stock ${max}`;
        return null;
      })
      .filter(Boolean);

    if (issues.length > 0) {
      flash(`Impossible de commander : ${issues.join(" • ")}`);
      return;
    }

    const c = {
      name: customer.name?.trim() || "Client",
      email: customer.email?.trim() || "",
      phone: customer.phone?.trim() || "",
    };

    const cgvStamp = `CGV acceptées le ${new Date().toISOString()}`;
    const mergedNote = [note.trim(), cgvStamp].filter(Boolean).join("\n");

    // If Supabase is configured, persist the order in DB (guest checkout).
    try {
      const res = await createOrderInDB({ customer: c, note: mergedNote, address: customer.address?.trim() || "" });
      if (res?.ok) {
        setLastOrder(res.order);
        navigate(`/merci?order=${encodeURIComponent(res.order.id)}`);
      } else {
        // Message plus clair si la DB refuse (ex: stock insuffisant)
        const msg = String(res?.error || "").toLowerCase();
        if (msg.includes("stock") || msg.includes("insuff") || msg.includes("rupt")) {
          flash("Stock insuffisant : mets à jour ton panier.");
          return;
        }
        const local = createOrder({ customer: c, note: mergedNote });
        setLastOrder(local);
        navigate(`/merci?order=${encodeURIComponent(local.id)}`);
      }
    } catch {
      const local = createOrder({ customer: c, note: mergedNote });
      setLastOrder(local);
      navigate(`/merci?order=${encodeURIComponent(local.id)}`);
    }

    setCart(getCart());
    setOpenCart(false);
    setNote("");
    setAcceptCgv(false);
    setCustomer((x) => ({ ...x, phone: "", address: "" }));
  }

  return (
    <div className="relative min-h-screen bg-black text-white font-cinzel tracking-wide antialiased">
      {/* Fond ambiance club (à remplacer si tu veux) */}
      <div className="pointer-events-none fixed inset-0 -z-10">
        <video
          className="absolute inset-0 w-full h-full object-cover opacity-35"
          src="/assets/club-bg.mp4"
          autoPlay
          muted
          loop
          playsInline
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(204,16,16,0.18)_0%,rgba(0,0,0,0.85)_55%,rgba(0,0,0,0.95)_100%)]" />
        <div className="absolute inset-0 bg-black/55" />
      </div>

      <header className="nv-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-6 md:py-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/LOGO.png.png"
              alt="Night Vision Logo"
              className="rounded glow-pulse h-11 w-11 md:h-16 md:w-16 shrink-0"
            />
            <span className="hidden sm:inline text-[10px] md:text-xs tracking-widest text-neutral-200 truncate">
              NIGHT VISION
            </span>
          </Link>

          {/* ✅ Sur mobile, on supprime le titre centré (qui chevauchait les boutons et mangeait les clics) */}
          <div className="hidden md:block text-[#CC1010] tracking-[0.42em] text-lg md:text-2xl lg:text-3xl title-halo select-none">
            NIGHT VISION
          </div>

          <nav className="flex items-center gap-2 md:gap-5 text-[10px] md:text-xs text-neutral-300 flex-wrap justify-end">
            <Link
              to="/eshop"
              className="whitespace-nowrap hover:text-white rounded-lg border border-neutral-800 bg-neutral-950/30 px-3 py-1.5"
            >
              ESHOP
            </Link>
            <Link
              to="/admin"
              className="whitespace-nowrap hover:text-white rounded-lg border border-neutral-800 bg-neutral-950/30 px-3 py-1.5"
            >
              ADMIN
            </Link>
            <button
              onClick={() => setOpenCart(true)}
              className="whitespace-nowrap hover:text-white rounded-lg border border-neutral-800 bg-neutral-950/30 px-3 py-1.5"
            >
              PANIER <span className="text-white/60">({cartCount})</span>
            </button>
          </nav>
        </div>
      </header>

      {uiMsg && (
        <div className="fixed z-50 bottom-5 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl border border-white/15 bg-black/80 backdrop-blur text-sm text-white shadow-lg">
          {uiMsg}
        </div>
      )}

      <NeonBandeau />

      <div className="py-10">
        <Section
          title="Produits"
          right={
            <div className="text-sm text-white/60">
              Paiement demo • commandes visibles dans l’admin
            </div>
          }
        >
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((p) => {
              const imgSrc = getProductImage(p);
              const label = (p.reference || p.id || "").toString().toUpperCase();

              return (
                <div
                  key={p.id}
                  className="card group rounded-2xl overflow-hidden"
                >
                  <ProductImageBox src={imgSrc} label={label} />

                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-sm text-white/60 mt-1">{p.description}</div>
                        <div className="text-xs text-white/45 mt-2">
                          Stock: <span className="font-semibold text-white/70">{Number(p.stock) || 0}</span>
                        </div>
                      </div>
                      <div className="font-semibold whitespace-nowrap">{formatEUR(p.priceCents)}</div>
                    </div>

                    <button
                      onClick={() => onAdd(p.id)}
                      disabled={Number(p.stock) <= 0}
                      className={`mt-4 w-full py-2 rounded-lg font-semibold ${
                        Number(p.stock) <= 0
                          ? "bg-white/15 text-white/50 cursor-not-allowed border border-white/10"
                          : "halo-sync bg-[#CC1010] text-white hover:opacity-90"
                      }`}
                    >
                      {Number(p.stock) <= 0 ? "Rupture de stock" : "Ajouter au panier"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {lastOrder && (
            <div className="mt-8 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4">
              <div className="font-semibold">Commande créée ✅</div>
              <div className="text-sm text-white/70 mt-1">
                ID : <span className="font-mono">{lastOrder.id}</span> — Total :{" "}
                <span className="font-semibold">{formatEUR(lastOrder.totalCents)}</span>
              </div>
              <div className="text-sm text-white/60 mt-2">
                Va dans <Link className="underline" to="/admin/orders">Admin → Commandes</Link> pour la
                traiter.
              </div>
            </div>
          )}
        </Section>
      </div>

      {openCart && (
        <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center p-3">
          <div className="w-full sm:max-w-xl rounded-2xl border border-white/10 bg-black overflow-hidden">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="font-semibold">Panier</div>
              <button
                onClick={() => setOpenCart(false)}
                className="text-white/60 hover:text-white"
              >
                Fermer
              </button>
            </div>

            <div className="p-4 max-h-[65vh] overflow-auto">
              {lines.length === 0 ? (
                <div className="text-white/60">Ton panier est vide.</div>
              ) : (
                <div className="space-y-3">
                  {lines.map((l) => (
                    <div
                      key={l.productId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
                    >
                      <div>
                        <div className="font-semibold">{l.p.name}</div>
                        <div className="text-sm text-white/60">{formatEUR(l.p.priceCents)}</div>
                        <div className="text-xs text-white/45 mt-1">
                          Stock: <span className="font-semibold text-white/70">{Number(l.p.stock) || 0}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onQty(l.productId, l.qty - 1)}
                          className="w-9 h-9 rounded-lg border border-white/15 hover:border-white/30"
                        >
                          –
                        </button>
                        <div className="w-10 text-center font-semibold">{l.qty}</div>
                        <button
                          onClick={() => onQty(l.productId, l.qty + 1)}
                          disabled={Number(l.p.stock) <= 0 || Number(l.qty) >= Number(l.p.stock)}
                          className={`w-9 h-9 rounded-lg border border-white/15 ${
                            Number(l.p.stock) <= 0 || Number(l.qty) >= Number(l.p.stock)
                              ? "opacity-40 cursor-not-allowed"
                              : "hover:border-white/30"
                          }`}
                        >
                          +
                        </button>
                      </div>
                      <div className="font-semibold whitespace-nowrap">{formatEUR(l.lineTotal)}</div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between pt-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-8">
                        <div className="text-white/60">Sous-total</div>
                        <div className="font-semibold">{formatEUR(subtotalCents)}</div>
                      </div>
                      <div className="flex items-center justify-between gap-8">
                        <div className="text-white/60">Livraison</div>
                        <div className="font-semibold">
                          {shippingCents === 0 ? (
                            <span className="text-emerald-200">Offerte</span>
                          ) : (
                            formatEUR(shippingCents)
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-8 pt-1">
                        <div className="text-white/60">Total</div>
                        <div className="text-xl font-semibold">{formatEUR(totalCents)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white/70">
                    <div className="font-semibold text-white/85">🚚 Livraison</div>
                    <div className="mt-1">
                      2,90 € • Offerte dès <span className="font-semibold">3 articles</span> (peu importe le modèle).
                    </div>
                    {cartCount < 3 ? (
                      <div className="mt-1 text-white/60">
                        Plus que <span className="font-semibold">{3 - cartCount}</span> article(s) pour l’obtenir.
                      </div>
                    ) : (
                      <div className="mt-1 text-emerald-200">Livraison offerte ✅</div>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 pt-2">
                    <div className="space-y-2">
                      <input
                        value={customer.name}
                        onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
                        placeholder="Nom"
                        className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 outline-none focus:border-white/25"
                      />
                      <input
                        value={customer.email}
                        onChange={(e) => setCustomer((c) => ({ ...c, email: e.target.value }))}
                        placeholder="Email (optionnel)"
                        className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 outline-none focus:border-white/25"
                      />
                      <input
                        value={customer.phone}
                        onChange={(e) => setCustomer((c) => ({ ...c, phone: e.target.value }))}
                        placeholder="Téléphone (optionnel)"
                        className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 outline-none focus:border-white/25"
                      />
                      <textarea
                        value={customer.address}
                        onChange={(e) => setCustomer((c) => ({ ...c, address: e.target.value }))}
                        placeholder="Adresse de livraison (optionnel pour la démo)"
                        className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 outline-none focus:border-white/25 min-h-[86px]"
                      />
                    </div>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Note (optionnel)"
                      className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 outline-none focus:border-white/25 min-h-[86px]"
                    />
                  </div>

                  <label className="mt-3 flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white/70 normal-case">
                    <input
                      type="checkbox"
                      checked={acceptCgv}
                      onChange={(e) => setAcceptCgv(e.target.checked)}
                      className="mt-1"
                    />
                    <span>
                      J’ai lu et j’accepte les{" "}
                      <Link to="/cgv" className="underline text-white/90">conditions générales de vente</Link>.
                    </span>
                  </label>

                  <div className="flex items-center justify-between gap-2 pt-3">
                    <button
                      onClick={() => {
                        clearCart();
                        setCart(getCart());
                      }}
                      className="px-3 py-2 rounded-lg border border-white/15 hover:border-white/30 text-sm"
                    >
                      Vider
                    </button>

                    <button
                      onClick={onCheckout}
                      disabled={!acceptCgv}
                      className={
                        "px-4 py-2 rounded-lg font-semibold " +
                        (!acceptCgv ? "bg-white/30 text-white/70 cursor-not-allowed" : "bg-white text-black hover:bg-white/90")
                      }
                    >
                      Passer la commande (demo)
                    </button>
                  </div>

                  <div className="text-xs text-white/40 pt-2">
                    * Démo : aucune CB ici. Si Supabase est configuré, la commande est enregistrée en base ; sinon en localStorage.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-neutral-900 bg-black py-10 text-center text-[10px] md:text-xs text-neutral-400 tracking-widest">
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 px-4">
          <span className="text-neutral-300">CONTACT@NIGHTVISION.FR</span>
          <span className="text-neutral-700">·</span>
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
