import React, { useEffect, useMemo, useState } from "react";
import {
  formatEUR,
  getCarouselSelection,
  getProducts,
  saveProducts,
  toggleCarouselSelection,
  upsertProductInDB,
  deleteProductFromDB,
  refreshProductsFromDB,
  uploadProductImage,
} from "../lib/store.js";
import { hasSupabaseConfig } from "../lib/supabaseClient.js";

function moneyToCents(str) {
  const s = String(str || "").replace(",", ".").replace(/[^\d.]/g, "");
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

function centsToMoney(cents) {
  const n = Number(cents || 0) / 100;
  return String(n.toFixed(2)).replace(".", ",");
}

function toInt(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/**
 * Corrige les dataURL qui ont un mauvais mime
 * (ex: data:image/jpeg;base64,iVB... alors que iVB = PNG).
 */
function normalizeDataUrl(src) {
  if (!src || typeof src !== "string") return "";
  const m = src.match(/^data:image\/([a-zA-Z0-9.+-]+);base64,(.*)$/);
  if (!m) return src;

  const declared = String(m[1] || "").toLowerCase();
  const b64 = String(m[2] || "");
  const head = b64.slice(0, 12);

  let real = declared;

  // Signatures base64 courantes
  if (head.startsWith("iVBORw0KGgo")) real = "png"; // PNG
  else if (head.startsWith("/9j/")) real = "jpeg"; // JPEG
  else if (head.startsWith("R0lGOD")) real = "gif"; // GIF
  else if (head.startsWith("UklGR")) real = "webp"; // WEBP
  else if (head.startsWith("PHN2Zy")) real = "svg+xml"; // SVG (souvent base64)

  if (real !== declared) {
    return `data:image/${real};base64,${b64}`;
  }
  return src;
}

function normalizeImages(arr) {
  const images = Array.isArray(arr) ? arr : [];
  return images.map(normalizeDataUrl).filter(Boolean);
}

const PRODUCT_BG_URL = "/product-bg.png";
let _bgImagePromise = null;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function loadBgImage() {
  if (_bgImagePromise) return _bgImagePromise;
  _bgImagePromise = loadImage(PRODUCT_BG_URL).catch((e) => {
    _bgImagePromise = null;
    throw e;
  });
  return _bgImagePromise;
}

function removeNearWhite(imageData, threshold = 245, softness = 18) {
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;

    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    // Near-white detection (works best with clean white backgrounds)
    if (r >= threshold && g >= threshold && b >= threshold) {
      const avg = (r + g + b) / 3;
      const k = Math.max(0, Math.min(1, (255 - avg) / softness)); // 0..1
      d[i + 3] = Math.round(a * k);
    }
  }
  return imageData;
}

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function processFileToPngBlob(file, bgImg) {
  // Load source image
  const srcUrl = URL.createObjectURL(file);
  let srcImg;
  try {
    srcImg = await loadImage(srcUrl);
  } finally {
    URL.revokeObjectURL(srcUrl);
  }

  // 1) Remove (approx.) white background on a canvas
  const cut = document.createElement("canvas");
  cut.width = srcImg.naturalWidth || srcImg.width;
  cut.height = srcImg.naturalHeight || srcImg.height;

  const cctx = cut.getContext("2d", { willReadFrequently: true });
  cctx.drawImage(srcImg, 0, 0, cut.width, cut.height);

  try {
    const imgData = cctx.getImageData(0, 0, cut.width, cut.height);
    cctx.putImageData(removeNearWhite(imgData), 0, 0);
  } catch {
    // If getImageData fails (rare), keep original
  }

  // 2) Composite over NV background
  const out = document.createElement("canvas");
  out.width = bgImg.naturalWidth || bgImg.width || 1600;
  out.height = bgImg.naturalHeight || bgImg.height || 900;

  const octx = out.getContext("2d");
  octx.drawImage(bgImg, 0, 0, out.width, out.height);

  // Fit product inside background (contain)
  const maxW = out.width * 0.9;
  const maxH = out.height * 0.9;
  const scale = Math.min(maxW / cut.width, maxH / cut.height);

  const w = Math.round(cut.width * scale);
  const h = Math.round(cut.height * scale);
  const x = Math.round((out.width - w) / 2);
  const y = Math.round((out.height - h) / 2);

  octx.drawImage(cut, x, y, w, h);

  // Export PNG (transparent product already merged into background)
  const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png", 0.92));
  if (!blob) throw new Error("Impossible d’exporter l’image (toBlob).");
  return blob;
}

async function fileListToDataUrls(fileList, referenceHint = "product") {
  const files = Array.from(fileList || []);
  if (!files.length) return [];

  const bgImg = await loadBgImage();
  const urls = [];

  for (let i = 0; i < files.length; i++) {
    const f = files[i];

    // Process → PNG blob
    const blob = await processFileToPngBlob(f, bgImg);

    // If Supabase is configured, upload to Storage and store the public URL.
    if (hasSupabaseConfig()) {
      const up = await uploadProductImage({ reference: referenceHint, blob });
      if (!up?.ok) throw new Error(up?.error || "Upload Supabase Storage impossible.");
      urls.push(up.publicUrl);
    } else {
      // Dev fallback (no backend): keep data URL locally
      urls.push(await blobToDataUrl(blob));
    }
  }

  return urls;
}

export default function AdminProducts() {
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const on = () => setTick((x) => x + 1);
    window.addEventListener("nv_products_updated", on);
    // Warm from DB on page load (if configured)
    refreshProductsFromDB().catch(() => {});
    return () => window.removeEventListener("nv_products_updated", on);
  }, []);

  const products = useMemo(() => getProducts(), [tick]);

  function normalizeText(s = "") {
    return String(s)
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      // on enlève espaces / tirets / underscores pour permettre "LC001" => "CLASSIQUE LC001 NOIR-NOIR"
      .replace(/[\s_-]+/g, "");
  }

  const filteredProducts = useMemo(() => {
    const q = normalizeText(search).trim();
    if (!q) return products;
    return products.filter((p) => {
      const hay = [p?.id, p?.name, p?.description]
        .filter(Boolean)
        .map(normalizeText)
        .join(" ");
      return hay.includes(q);
    });
  }, [products, search]);

  const carouselSel = useMemo(() => getCarouselSelection(), [tick]);

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    id: "",
    name: "",
    price: "",
    stock: "0",
    description: "",
    active: true,
    images: [],
  });

  function resetForm() {
    setEditingId(null);
    setForm({ id: "", name: "", price: "", stock: "0", description: "", active: true, images: [] });
  }

  function hydrateForEdit(p) {
    const imgs =
      (Array.isArray(p.images) && p.images.length ? p.images : null) ||
      (p.image ? [p.image] : null) ||
      (p.image_url ? [p.image_url] : null) ||
      [];

    setEditingId(p.id);
    setForm({
      id: p.id,
      name: p.name || "",
      price: centsToMoney(p.priceCents || 0),
      stock: String(Number.isFinite(Number(p.stock)) ? p.stock : 0),
      description: p.description || "",
      active: !!p.active,
      images: normalizeImages(imgs),
    });
  }

  async function onUploadImages(e) {
    const urls = await fileListToDataUrls(e.target.files, String(form.id || form.name || "product").trim() || "product");
    const normalized = normalizeImages(urls);
    setForm((f) => ({ ...f, images: [...(f.images || []), ...normalized].slice(0, 10) }));
    e.target.value = "";
  }

  function removeImage(ix) {
    setForm((f) => ({ ...f, images: (f.images || []).filter((_, i) => i !== ix) }));
  }

  async function addOrSave() {
    const id = String(form.id || "").trim();
    if (!id) return alert("ID requis (ex: nv-stickers)");

    const images = normalizeImages(form.images);
    const primary = images[0] || "";

    const nextProduct = {
      id,
      name: String(form.name || "").trim() || "Nouveau produit",
      priceCents: moneyToCents(form.price),
      description: String(form.description || ""),
      images,
      image: primary,
      // si ta DB utilise image_url, on le remplit aussi (sans casser le store)
      image_url: primary,
      stock: toInt(form.stock),
      active: !!form.active,
    };

    // If DB is configured, avoid storing huge multi-images in localStorage (quota)
    const localProduct = hasSupabaseConfig() ? { ...nextProduct, images: primary ? [primary] : [] } : nextProduct;

    // enforce unique IDs when creating
    if (!editingId && products.some((p) => p.id === id)) {
      return alert("ID déjà utilisé. Choisis un autre ID.");
    }

    // Update local cache immediately (works offline / if DB not ready)
    const localNext = editingId
      ? products.map((p) => (p.id === editingId ? { ...p, ...localProduct, id: editingId } : p))
      : [localProduct, ...products];

    saveProducts(localNext);
    setTick((x) => x + 1);
    resetForm();

    // Progressive DB write (Supabase). Requires RLS policies for admin writes.
    try {
      const res = await upsertProductInDB(nextProduct);
      if (!res.ok) {
        // Keep local, but warn.
        alert(`DB: ${res.error}
\n(Le produit est resté en localStorage)`);
        return;
      }
      // Sync local cache from DB (source of truth)
      await refreshProductsFromDB();
      setTick((x) => x + 1);
    } catch (e) {
      alert(`DB: ${e?.message || e}\n\n(Le produit est resté en localStorage)`);
    }
  }

  async function remove(id) {
    if (!confirm("Supprimer ce produit ?")) return;

    // Optimistic local delete
    const next = products.filter((p) => p.id !== id);
    saveProducts(next);
    setTick((x) => x + 1);

    // Progressive DB delete
    try {
      const res = await deleteProductFromDB(id);
      if (!res.ok) {
        alert(`DB: ${res.error}\n\n(Suppression faite en localStorage seulement)`);
        return;
      }
      await refreshProductsFromDB();
      setTick((x) => x + 1);
    } catch (e) {
      alert(`DB: ${e?.message || e}\n\n(Suppression faite en localStorage seulement)`);
    }
  }

  function toggleActive(id) {
    const next = products.map((p) => (p.id === id ? { ...p, active: !p.active } : p));
    saveProducts(next);
    setTick((x) => x + 1);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-wide">Produits</h1>
        <button
          onClick={async () => {
            await refreshProductsFromDB().catch(() => {});
            setTick((x) => x + 1);
          }}
          className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25 w-full sm:w-auto"
        >
          Rafraîchir
        </button>
      </div>

      <div className="mt-6 grid lg:grid-cols-3 gap-4">
        {/* Form */}
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="font-semibold">{editingId ? "Modifier un produit" : "Ajouter un produit"}</div>

          <div className="mt-3 grid gap-2">
            <input
              value={form.id}
              onChange={(e) => setForm((f) => ({ ...f, id: e.target.value }))}
              placeholder="ID (slug) ex: nv-stickers"
              disabled={!!editingId}
              className={`px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25 ${
                editingId ? "opacity-60 cursor-not-allowed" : ""
              }`}
            />
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Nom"
              className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                placeholder="Prix (€) ex: 9,00"
                className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25"
              />
              <input
                value={form.stock}
                onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                placeholder="Stock"
                className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25"
              />
            </div>

            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Description"
              rows={4}
              className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25"
            />

            <label className="flex items-center gap-2 text-sm text-white/80">
              <input
                type="checkbox"
                checked={!!form.active}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
              />
              Actif dans le shop
            </label>

            <div className="mt-2">
              <div className="text-sm text-white/80 mb-2">Photos (modèles / produit)</div>

              <label className="inline-flex items-center gap-2 text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25 cursor-pointer">
                <span>📷 Ajouter des photos</span>
                <input type="file" accept="image/*" multiple onChange={onUploadImages} className="hidden" />
              </label>

              <div className="text-xs text-white/50 mt-2">
                * Les images sont automatiquement “défondées” (si fond blanc) puis compositées sur le fond NIGHT VISION, puis uploadées sur Supabase Storage (bucket: product-images). Limite conseillée : 10 images / produit.
              </div>

              {form.images?.length > 0 && (
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {form.images.map((src, ix) => (
                    <div key={ix} className="relative rounded-lg overflow-hidden border border-white/10">
                      <img src={normalizeDataUrl(src)} alt="" className="w-full h-16 object-cover" />
                      <button
                        type="button"
                        onClick={() => removeImage(ix)}
                        className="absolute top-1 right-1 text-xs px-2 py-1 rounded bg-black/70 border border-white/10 hover:border-white/25"
                        title="Retirer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 mt-2">
              <button
                onClick={addOrSave}
                className="flex-1 px-4 py-2 rounded-lg bg-white text-black font-medium hover:opacity-90"
              >
                {editingId ? "Enregistrer" : "Ajouter"}
              </button>

              {editingId && (
                <button
                  onClick={resetForm}
                  className="px-4 py-2 rounded-lg border border-white/10 hover:border-white/25 text-white/80"
                >
                  Annuler
                </button>
              )}
            </div>

            <div className="text-xs text-white/40">* Démo localStorage. Pour production : DB + auth.</div>
          </div>
        </div>

        {/* List */}
        <div className="lg:col-span-2 rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="font-semibold">Liste des produits</div>

          <div className="mt-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder='Rechercher (ex: "LC001", "LD", "NOIR", ... )'
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 focus:outline-none focus:border-white/25"
            />
            <div className="text-xs text-white/45 mt-1">
              Astuce : tu peux taper juste la référence partielle (ex : <span className="font-mono">LC001</span>).
            </div>
          </div>

          <div className="mt-4 divide-y divide-white/10">
            {filteredProducts.map((p) => {
              const thumb = normalizeDataUrl(
                p.image || p.image_url || (Array.isArray(p.images) ? p.images[0] : "")
              );

              return (
                <div key={p.id} className="py-4 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="flex items-start gap-3 w-full min-w-0">
                    <div className="w-16 h-16 rounded-lg overflow-hidden border border-white/10 bg-black/40 shrink-0">
                      {thumb ? (
                        <img src={thumb} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full grid place-items-center text-white/30 text-xs">No img</div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <div className="font-medium">{p.name}</div>
                        {p.active ? (
                          <span className="text-xs px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-500/20">
                            ACTIF
                          </span>
                        ) : (
                          <span className="text-xs px-2 py-1 rounded-full bg-white/5 text-white/60 border border-white/10">
                            INACTIF
                          </span>
                        )}
                        {Number(p.stock) <= 0 && (
                          <span className="text-xs px-2 py-1 rounded-full bg-red-500/15 text-red-200 border border-red-500/20">
                            RUPTURE
                          </span>
                        )}

                        {carouselSel?.[p.id] ? (
                          <span className="text-xs px-2 py-1 rounded-full bg-[#CC1010]/15 text-red-200 border border-[#CC1010]/25">
                            CAROUSEL
                          </span>
                        ) : null}
                      </div>

                      <div className="text-sm text-white/60 mt-1">
                        <span className="font-mono">{p.id}</span> • {formatEUR(p.priceCents)} • Stock :{" "}
                        <span className="text-white/80">{Number.isFinite(Number(p.stock)) ? p.stock : 0}</span>
                      </div>

                      {p.description && <div className="text-sm text-white/70 mt-1 max-w-2xl">{p.description}</div>}
                    </div>
                  </div>

                  <div className="w-full lg:w-auto flex flex-col gap-2 lg:items-end">
                    <div className="flex flex-wrap gap-2 justify-start lg:justify-end">
                      <button
                        onClick={() => hydrateForEdit(p)}
                        className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25 w-full sm:w-auto"
                      >
                        Modifier
                      </button>

                      <button
                        onClick={() => toggleActive(p.id)}
                        className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25 w-full sm:w-auto"
                      >
                        {p.active ? "Désactiver" : "Activer"}
                      </button>

                      <button
                        onClick={() => toggleCarouselSelection(p.id)}
                        className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25 w-full sm:w-auto"
                        title="Choisir les modèles visibles dans le carousel de la Home"
                      >
                        {carouselSel?.[p.id] ? "Retirer carousel" : "Mettre carousel"}
                      </button>

                      <button
                        onClick={() => remove(p.id)}
                        className="text-sm px-3 py-2 rounded-lg border border-white/10 hover:border-white/25 text-red-200 w-full sm:w-auto"
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredProducts.length === 0 && (
              <div className="py-6 text-white/60">Aucun produit.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
