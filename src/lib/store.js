// Simple localStorage-backed store for the demo Eshop/Admin.
// No backend required; safe defaults; resilient to corrupted storage.
// Optional: Supabase DB (progressive migration). If configured, products can be fetched from DB and cached locally.

import { hasSupabaseConfig, supabase } from "./supabaseClient.js";
import { assertAdmin } from "./adminCheck.js";

const KEY_PRODUCTS = "nv_products_v1";
const KEY_CART = "nv_cart_v1";
const KEY_ORDERS = "nv_orders_v1";
const KEY_CAROUSEL = "nv_carousel_v1";

const EVT_PRODUCTS = "nv_products_updated";
const EVT_ORDERS = "nv_orders_updated";


/* localStorage safe helpers */
function lsGet(key) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function lsSet(key, value) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}
function lsRemove(key) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function normalizeCart(cart) {
  const items = Array.isArray(cart?.items) ? cart.items : [];
  return {
    items: items
      .map((i) => ({
        productId: String(i?.productId || "").trim(),
        qty: Math.max(0, Math.floor(Number(i?.qty) || 0)),
      }))
      .filter((i) => i.productId && i.qty > 0),
  };
}


function emitEvent(name) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name));
}

// --- Carousel picks (home page) ---
// Permet de choisir quels modèles s'affichent dans le carousel "NOS MODÈLES"
// Sans dépendre de la DB (donc compatible Supabase sans migration).
export function getCarouselSelection() {
  const raw = lsGet(KEY_CAROUSEL);
  const map = safeParse(raw, {});
  return map && typeof map === "object" ? map : {};
}

async function updateCarouselFlagInDB(reference, value) {
  // Best-effort: if the DB has a `carousel` boolean column, we persist the flag.
  // If the column/table/RLS isn't ready, we silently ignore (localStorage keeps working).
  try {
    const client = supabase();
    if (!client) return;
    const a = await assertAdmin({ client });
    if (!a.ok) return;
    const ref = String(reference || "").trim();
    if (!ref) return;
    const { error } = await client
      .from("products")
      .update({ carousel: !!value })
      .eq("reference", ref);
    if (error) {
      // ignore (column missing, RLS, etc.)
    }
  } catch {
    // ignore
  }
}

export function setCarouselSelection(productId, value) {
  const id = String(productId || "").trim();
  if (!id) return getCarouselSelection();
  const next = { ...getCarouselSelection(), [id]: !!value };
  lsSet(KEY_CAROUSEL, JSON.stringify(next));
  // Best-effort DB sync (multi-device)
  updateCarouselFlagInDB(id, !!value);
  // On réutilise l'event produits pour rafraîchir la home
  emitEvent(EVT_PRODUCTS);
  return next;
}

export function toggleCarouselSelection(productId) {
  const id = String(productId || "").trim();
  if (!id) return getCarouselSelection();
  const cur = getCarouselSelection();
  const next = { ...cur, [id]: !cur[id] };
  lsSet(KEY_CAROUSEL, JSON.stringify(next));
  // Best-effort DB sync (multi-device)
  updateCarouselFlagInDB(id, !!next[id]);
  emitEvent(EVT_PRODUCTS);
  return next;
}

let _dbProductsWarm = false;
let _dbOrdersWarm = false;

// In-memory caches to avoid localStorage quota issues (especially with base64 images).
let _productsCache = null;

// Shipping rule: 2,90 € fixed, free from the 3rd item (qty total >= 3).
export function calcShippingCents(itemsCount) {
  const n = Math.max(0, Math.floor(Number(itemsCount) || 0));
  return n >= 3 ? 0 : 290;
}

function safeParse(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function normalizeProduct(p) {
  const image = p?.image || "";
  const images = Array.isArray(p?.images) ? p.images.filter(Boolean) : (image ? [image] : []);
  const stock = Number.isFinite(Number(p?.stock)) ? Number(p.stock) : 0;
  return {
    id: String(p?.id || "").trim(),
    name: String(p?.name || "").trim(),
    priceCents: Number.isFinite(Number(p?.priceCents)) ? Number(p.priceCents) : 0,
    description: String(p?.description || ""),
    image: images[0] || image || "",
    images,
    stock: Math.max(0, Math.floor(stock)),
    // default active = true unless explicitly false
    active: p?.active !== false,
    // optional: carousel flag (if present in local cache or DB)
    carousel: p?.carousel === true,
  };
}

function normalizeProducts(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map(normalizeProduct).filter((p) => p.id);
}

function seedProducts() {
  // Default demo catalog shown on first launch.
  // Prices are in cents.
  return normalizeProducts([
    {
      id: "nv-lunettes",
      name: "Lunettes Night Vision",
      description: "Lunettes immersives — expérience premium.",
      priceCents: 900,
      stock: 250,
      active: true,
      image: "",
      images: [],
    },
    {
      id: "nv-hygiene",
      name: "Kit hygiène",
      description: "Lingettes + protections — prêt à l'emploi.",
      priceCents: 200,
      stock: 500,
      active: true,
      image: "",
      images: [],
    },
    {
      id: "nv-pack-50",
      name: "Pack 50 lunettes",
      description: "Pack pour démarrer (50 unités).",
      priceCents: 39900,
      stock: 20,
      active: true,
      image: "",
      images: [],
    },
  ]);
}


export async function refreshProductsFromDB() {
  const client = supabase();
  if (!client) return getProducts();
  // ✅ On tente de récupérer un éventuel flag `carousel` (pour que la sélection soit partagée entre devices).
  // Si la colonne n'existe pas encore, on retombe automatiquement sur la requête sans `carousel`.
  let data, error;
  {
    const res = await client
      .from("products")
      .select("id, name, reference, price, stock, active, image_url, carousel, created_at")
      .order("created_at", { ascending: false });
    data = res.data;
    error = res.error;
  }
  if (error && String(error?.message || "").toLowerCase().includes("carousel")) {
    const res2 = await client
      .from("products")
      .select("id, name, reference, price, stock, active, image_url, created_at")
      .order("created_at", { ascending: false });
    data = res2.data;
    error = res2.error;
  }

  if (error) {
    // Keep local data if DB fails.
    return getProducts();
  }

  const mapped = (Array.isArray(data) ? data : []).map((r) => {
    const ref = String(r?.reference || "").trim();
    const id = ref || `p-${r?.id}`;
    // Keep the numeric DB id (useful for order_items.product_id and fast joins)
    const dbId = Number.isFinite(Number(r?.id)) ? Number(r.id) : null;
    const priceNum = Number(r?.price || 0);
    const priceCents = Number.isFinite(priceNum) ? Math.round(priceNum * 100) : 0;
    const stock = Number.isFinite(Number(r?.stock)) ? Math.max(0, Math.floor(Number(r.stock))) : 0;
    const image = String(r?.image_url || "").trim();
    return {
      id,
      dbId,
      name: String(r?.name || "").trim(),
      description: "",
      priceCents,
      stock,
      active: r?.active !== false,
      carousel: r?.carousel === true,
      image,
      images: image ? [image] : [],
    };
  });

  saveProducts(mapped);
  emitEvent(EVT_PRODUCTS);
  return mapped;
}

export async function upsertProductInDB(product) {
  // Map our local product model to the current Supabase schema (products: reference, name, price, stock, active, image_url).
  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };
  const a = await assertAdmin({ client });
  if (!a.ok) return { ok: false, error: a.error || "Accès refusé." };

  const reference = String(product?.id || "").trim();
  const name = String(product?.name || "").trim();
  const price = Number((Number(product?.priceCents || 0) / 100).toFixed(2));
  const stock = Number.isFinite(Number(product?.stock)) ? Math.max(0, Math.floor(Number(product.stock))) : 0;
  const active = product?.active !== false;
  const image_url = Array.isArray(product?.images) && product.images.length ? String(product.images[0]) : String(product?.image || "");

  const payload = { reference, name, price, stock, active, image_url };

  const { data, error } = await client
    .from("products")
    .upsert(payload, { onConflict: "reference" })
    .select("id, name, reference, price, stock, active, image_url, created_at")
    .single();

  if (error) return { ok: false, error: error.message };

  // Refresh local cache from DB to keep IDs consistent.
  await refreshProductsFromDB().catch(() => {});
  return { ok: true, data };
}


// --- Storage (product images) ---
// Upload an already-processed image blob to Supabase Storage and return a public URL.
// Requires a bucket named `product-images` and an INSERT policy on storage.objects.
// (We reuse the same "admin header" mechanism as for DB writes.)
export async function uploadProductImage({ reference = "product", blob }) {
  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };
  const a = await assertAdmin({ client });
  if (!a.ok) return { ok: false, error: a.error || "Accès refusé." };
  if (!blob) return { ok: false, error: "Aucun fichier image." };

  const bucket = "product-images";

  const safeRef = String(reference || "product")
    .trim()
    .slice(0, 80)
    .replace(/[^a-zA-Z0-9_-]+/g, "_");

  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now();
  const path = `${safeRef}/${ts}-${rand}.png`;

  const { error } = await client.storage.from(bucket).upload(path, blob, {
    contentType: blob.type || "image/png",
    upsert: false,
  });

  if (error) return { ok: false, error: error.message };

  const { data } = client.storage.from(bucket).getPublicUrl(path);
  const publicUrl = data?.publicUrl || "";

  return { ok: true, publicUrl, path };
}

export async function deleteProductFromDB(reference) {
  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };
  const a = await assertAdmin({ client });
  if (!a.ok) return { ok: false, error: a.error || "Accès refusé." };
  const ref = String(reference || "").trim();
  if (!ref) return { ok: false, error: "Reference manquante." };

  const { error } = await client.from("products").delete().eq("reference", ref);
  if (error) return { ok: false, error: error.message };

  await refreshProductsFromDB().catch(() => {});
  return { ok: true };
}

export function getProducts() {
  // Prefer in-memory cache when available (works even if localStorage is full).
  if (Array.isArray(_productsCache)) return _productsCache;

  const raw = lsGet(KEY_PRODUCTS);
  const arr = safeParse(raw, []);
  const products = normalizeProducts(Array.isArray(arr) ? arr : []);

  // If Supabase is configured, warm from DB once in background and DO NOT seed demo products.
  if (hasSupabaseConfig()) {
    if (!_dbProductsWarm) {
      _dbProductsWarm = true;
      refreshProductsFromDB().catch(() => {});
    }
    _productsCache = products;
    return products;
  }

  // Seed demo products only for the localStorage-only mode.
  if (products.length === 0) {
    const seeded = seedProducts();
    saveProducts(seeded);
    return seeded;
  }

  _productsCache = products;
  return products;
}

export function saveProducts(products) {
  const normalized = normalizeProducts(products);
  _productsCache = normalized;

  // Avoid localStorage quota issues when Supabase is enabled (base64 images can be huge).
  // We still try to persist a lightweight copy for quick boot, but the DB remains the source of truth.
  const storageSafe = hasSupabaseConfig()
    ? normalized.map((p) => ({ ...p, image: "", images: [] }))
    : normalized;

  lsSet(KEY_PRODUCTS, JSON.stringify(storageSafe));
  emitEvent(EVT_PRODUCTS);
}

export function getCart() {
  const raw = lsGet(KEY_CART);
  const parsed = safeParse(raw, { items: [] });
  return normalizeCart(parsed);
}
export function saveCart(cart) {
  lsSet(KEY_CART, JSON.stringify(normalizeCart(cart)));
}
export function addToCart(productId, qty = 1) {
  const products = getProducts();
  const p = products.find((x) => x.id === productId);
  const max = p ? (p.stock > 0 ? p.stock : 0) : 0;

  const cart = getCart();
  const existing = cart.items.find((i) => i.productId === productId);
  const currentQty = existing ? existing.qty : 0;

  const nextQty = max === 0 ? 0 : Math.min(max, currentQty + qty);

  if (existing) existing.qty = nextQty;
  else if (nextQty > 0) cart.items.push({ productId, qty: nextQty });

  // remove if zero
  cart.items = cart.items.filter((i) => i.qty > 0);

  saveCart(cart);
  return cart;
}

export function updateCartQty(productId, qty) {
  const products = getProducts();
  const p = products.find((x) => x.id === productId);
  const max = p ? (p.stock > 0 ? p.stock : 0) : 0;

  const cart = getCart();
  const desired = Math.max(0, Math.floor(Number(qty) || 0));
  const clamped = max === 0 ? 0 : Math.min(max, desired);

  cart.items = cart.items
    .map((i) => (i.productId === productId ? { ...i, qty: clamped } : i))
    .filter((i) => i.qty > 0);

  saveCart(cart);
  return cart;
}

export function clearCart() {
  const cart = { items: [] };
  saveCart(cart);
  return cart;
}

export function getOrders() {
  const raw = lsGet(KEY_ORDERS);
  const arr = safeParse(raw, []);
  const orders = Array.isArray(arr) ? arr : [];

  // Progressive DB migration: if Supabase is configured, warm the cache in background once.
  if (!_dbOrdersWarm && hasSupabaseConfig()) {
    _dbOrdersWarm = true;
    refreshOrdersFromDB().catch(() => {});
  }

  return orders;
}

export function saveOrders(orders) {
  lsSet(KEY_ORDERS, JSON.stringify(orders));
  emitEvent(EVT_ORDERS);
}

export function createOrder({ customer, note }) {
  const products = getProducts();
  const cart = getCart();
  const now = new Date();

  const lines = cart.items
    .map((i) => {
      const p = products.find((x) => x.id === i.productId);
      if (!p) return null;
      const qty = Math.max(0, Math.floor(i.qty || 0));
      if (qty <= 0) return null;

      // clamp to stock (if stock is 0, product is not purchasable)
      const purchQty = p.stock > 0 ? Math.min(p.stock, qty) : 0;
      if (purchQty <= 0) return null;

      return {
        productId: p.id,
        name: p.name,
        priceCents: p.priceCents,
        qty: purchQty,
        lineTotalCents: p.priceCents * purchQty,
      };
    })
    .filter(Boolean);

  const itemsCount = lines.reduce((sum, l) => sum + (l.qty || 0), 0);
  const subtotalCents = lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
  const shippingCents = calcShippingCents(itemsCount);
  const totalCents = subtotalCents + shippingCents;

  const order = {
    id: `NV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
      now.getDate()
    ).padStart(2, "0")}-${Math.random().toString(16).slice(2, 6).toUpperCase()}`,
    createdAt: now.toISOString(),
    status: "PENDING",
    customer: customer || { name: "Client", email: "" },
    note: note || "",
    lines,
    itemsCount,
    subtotalCents,
    shippingCents,
    totalCents,
  };

  // Decrement stock locally
  const updatedProducts = products.map((p) => {
    const line = lines.find((l) => l.productId === p.id);
    if (!line) return p;
    const nextStock = Math.max(0, (p.stock || 0) - line.qty);
    return { ...p, stock: nextStock };
  });
  saveProducts(updatedProducts);

  const orders = getOrders();
  orders.unshift(order);
  saveOrders(orders);
  clearCart();
  return order;
}

export async function refreshOrdersFromDB() {
  const client = supabase();
  if (!client) return getOrders();
  const a = await assertAdmin({ client });
  if (!a.ok) return getOrders();

  // 1) Orders (simple query)
  // On essaie d'abord avec les colonnes de facturation si elles existent.
  let ordersData = null;
  let ordersError = null;
  const selectWithInvoice =
    "id, created_at, status, total, subtotal, shipping, customer_name, customer_email, customer_phone, address, notes, invoice_number, invoice_issued_at";
  const selectFallback =
    "id, created_at, status, total, subtotal, shipping, customer_name, customer_email, customer_phone, address, notes";

  {
    const r1 = await client
      .from("orders")
      .select(selectWithInvoice)
      .order("created_at", { ascending: false });
    ordersData = r1.data;
    ordersError = r1.error;

    // Si la colonne n'existe pas encore, on retente sans.
    if (ordersError && String(ordersError.message || ordersError).toLowerCase().includes("invoice")) {
      const r2 = await client
        .from("orders")
        .select(selectFallback)
        .order("created_at", { ascending: false });
      ordersData = r2.data;
      ordersError = r2.error;
    }
  }

  if (ordersError) {
    console.error("[refreshOrdersFromDB] orders", ordersError);
    return getOrders();
  }

  const ordersRaw = Array.isArray(ordersData) ? ordersData : [];

  // 2) Items (separate query => avoids PostgREST embed errors if FK is missing)
  let itemsByOrderId = {};
  try {
    const ids = ordersRaw.map((o) => o?.id).filter((v) => v !== null && v !== undefined);
    if (ids.length) {
      const { data: itemsData, error: itemsError } = await client
        .from("order_items")
        .select("id, order_id, product_ref, product_id, name, price, qty, line_total, created_at")
        .in("order_id", ids);

      if (itemsError) {
        console.warn("[refreshOrdersFromDB] order_items", itemsError);
      } else if (Array.isArray(itemsData)) {
        itemsByOrderId = itemsData.reduce((acc, it) => {
          const key = it.order_id;
          if (key !== null && key !== undefined) {
            (acc[key] ||= []).push(it);
          }
          return acc;
        }, {});
      }
    }
  } catch (e) {
    console.warn("[refreshOrdersFromDB] order_items", e);
  }

  const data = ordersRaw.map((o) => ({
    ...o,
    order_items: itemsByOrderId[o.id] || [],
  }));

  const mapped = (Array.isArray(data) ? data : []).map((o) => {
    const createdAt = o?.created_at ? new Date(o.created_at).toISOString() : new Date().toISOString();
    const subtotalNum = Number(o?.subtotal ?? 0);
    const shippingNum = Number(o?.shipping ?? 0);
    const totalNum = Number(o?.total ?? 0);
    const toCents = (n) => (Number.isFinite(n) ? Math.round(n * 100) : 0);

    const lines = (Array.isArray(o?.order_items) ? o.order_items : []).map((l) => {
      const priceNum = Number(l?.price ?? 0);
      const qty = Math.max(0, Math.floor(Number(l?.qty) || 0));
      const lineTotalNum = Number(l?.line_total ?? priceNum * qty);

      const productRef = String(l?.product_ref || "").trim();
      const productDbIdRaw = l?.product_id;
      const productDbId = Number.isFinite(Number(productDbIdRaw)) ? Number(productDbIdRaw) : null;
      // Keep a stable "productId" for the UI while also exposing dbId/ref for better matching in admin.
      const productId = productRef || (productDbId != null ? String(productDbId) : "");

      return {
        productId,
        productRef,
        productDbId,
        name: String(l?.name || "").trim(),
        priceCents: toCents(priceNum),
        qty,
        lineTotalCents: toCents(lineTotalNum),
      };
    });

    return {
      id: String(o?.id ?? ""),
      createdAt,
      status: String(o?.status || "PENDING"),
      invoiceNumber: o?.invoice_number ? String(o.invoice_number) : "",
      invoiceIssuedAt: o?.invoice_issued_at ? String(o.invoice_issued_at) : "",
      invoiceQontoSentAt: o?.invoice_qonto_sent_at ? String(o.invoice_qonto_sent_at) : "",
      customer: {
        name: String(o?.customer_name || "Client"),
        email: String(o?.customer_email || ""),
        phone: String(o?.customer_phone || ""),
        address: String(o?.address || ""),
      },
      note: String(o?.notes || ""),
      lines,
      itemsCount: lines.reduce((s, l) => s + (l.qty || 0), 0),
      subtotalCents: toCents(subtotalNum),
      shippingCents: toCents(shippingNum),
      totalCents: toCents(totalNum),
    };
  });

  // Important: do NOT wipe local demo orders if the DB table is empty.
  // This project supports a localStorage demo mode; when Supabase is configured
  // but no DB orders exist yet (or inserts are not set up), we keep the local
  // orders so the Admin "Commandes" page stays consistent with the dashboard.
  if (mapped.length === 0) {
    const raw = lsGet(KEY_ORDERS);
    const local = safeParse(raw, []);
    const localOrders = Array.isArray(local) ? local : [];
    if (localOrders.length > 0) return localOrders;
  }

  saveOrders(mapped);
  return mapped;
}

export async function createOrderInDB({ customer, note, address }) {
  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };

  const products = getProducts();
  const cart = getCart();

  const lines = cart.items
    .map((i) => {
      const p = products.find((x) => x.id === i.productId);
      if (!p) return null;
      const qty = Math.max(0, Math.floor(i.qty || 0));
      if (qty <= 0) return null;
      // clamp to stock (if stock is 0, product is not purchasable)
      const purchQty = p.stock > 0 ? Math.min(p.stock, qty) : 0;
      if (purchQty <= 0) return null;
      return {
        // productId is the canonical reference (ex: LS002NOIR-NOIR)
        productId: p.id,
        // productDbId is the numeric PK in `products` (optional but recommended)
        productDbId: Number.isFinite(Number(p.dbId)) ? Number(p.dbId) : null,
        name: p.name,
        priceCents: p.priceCents,
        qty: purchQty,
        lineTotalCents: p.priceCents * purchQty,
      };
    })
    .filter(Boolean);

  const itemsCount = lines.reduce((s, l) => s + (l.qty || 0), 0);
  const subtotalCents = lines.reduce((s, l) => s + l.lineTotalCents, 0);
  const shippingCents = calcShippingCents(itemsCount);
  const totalCents = subtotalCents + shippingCents;

  const toNum = (cents) => Number((Number(cents || 0) / 100).toFixed(2));

  const payload = {
    status: "PENDING",
    customer_name: String(customer?.name || "Client"),
    customer_email: String(customer?.email || ""),
    customer_phone: String(customer?.phone || ""),
    address: String(address || ""),
    notes: String(note || ""),
    subtotal: toNum(subtotalCents),
    shipping: toNum(shippingCents),
    total: toNum(totalCents),
  };

  const { data: orderRow, error: orderErr } = await client
    .from("orders")
    .insert(payload)
    .select("id, created_at")
    .single();

  if (orderErr) return { ok: false, error: orderErr.message };

  const orderId = orderRow?.id;
  const itemsPayload = lines.map((l) => ({
    order_id: orderId,
    // Keep both: reference string + numeric FK (when available)
    product_ref: String(l.productId || "").trim(),
    product_id: l.productDbId,
    name: String(l.name),
    price: toNum(l.priceCents),
    qty: Number(l.qty),
    line_total: toNum(l.lineTotalCents),
  }));

  // Insert order items.
  // If this fails (ex: trigger blocks due to out-of-stock), we try to clean up the order row.
  const { error: itemsErr } = await client.from("order_items").insert(itemsPayload);
  if (itemsErr) {
    try {
      await client.from("orders").delete().eq("id", orderId);
    } catch {
      // ignore cleanup errors
    }
    return { ok: false, error: itemsErr.message };
  }

  // Stock is decremented when the order becomes PAID/SHIPPED (via DB trigger).
  // Do not decrement stock here to avoid double-decrement.


  // Keep local cache in sync
  await refreshOrdersFromDB().catch(() => {});
  clearCart();

  return {
    ok: true,
    order: {
      id: String(orderId),
      createdAt: orderRow?.created_at ? new Date(orderRow.created_at).toISOString() : new Date().toISOString(),
      status: "PENDING",
      customer: {
        name: String(payload.customer_name),
        email: String(payload.customer_email),
        phone: String(payload.customer_phone),
        address: String(payload.address),
      },
      note: String(payload.notes),
      lines,
      itemsCount,
      subtotalCents,
      shippingCents,
      totalCents,
    },
  };
}

export function setOrderStatus(orderId, status) {
  const orders = getOrders();
  const next = orders.map((o) => (o.id === orderId ? { ...o, status } : o));
  saveOrders(next);
  return next;
}

export async function setOrderStatusInDB(orderId, status) {
  const idStr = String(orderId);
  const isDbId = /^\d+$/.test(idStr);

  // Local/demo order (ex: NV-2025...) => update local cache only
  if (!isDbId) {
    setOrderStatus(orderId, status);
    return { ok: true, localOnly: true };
  }

  // DB order => nécessite un compte admin (Supabase Auth + RLS)
  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };
  const a = await assertAdmin({ client });
  if (!a.ok) return { ok: false, error: a.error || "Accès refusé." };

  const { error } = await client
    .from("orders")
    .update({ status: String(status || "PENDING") })
    .eq("id", Number(orderId));

  if (error) return { ok: false, error: error.message };

  await refreshOrdersFromDB().catch(() => {});
  return { ok: true };
}



export function setInvoiceIssuedAt(orderId, iso) {
  const orders = getOrders();
  const next = orders.map((o) =>
    o.id === orderId ? { ...o, invoiceIssuedAt: String(iso || new Date().toISOString()) } : o
  );
  saveOrders(next);
  return next;
}

// Marque la facture comme "éditée" (utile pour la compta) : 1ère ouverture de /admin/invoice/:id
export async function markInvoiceIssuedInDB(orderId) {
  const idStr = String(orderId);
  const isDbId = /^\d+$/.test(idStr);
  const nowIso = new Date().toISOString();

  // Local/demo order => cache only
  if (!isDbId) {
    setInvoiceIssuedAt(orderId, nowIso);
    return { ok: true, localOnly: true };
  }

  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };
  const a = await assertAdmin({ client });
  if (!a.ok) return { ok: false, error: a.error || "Accès refusé." };

  const { error } = await client
    .from("orders")
    .update({ invoice_issued_at: nowIso })
    .eq("id", Number(orderId))
    .is("invoice_issued_at", null);

  if (error) return { ok: false, error: error.message };

  await refreshOrdersFromDB().catch(() => {});
  return { ok: true };
}
export function formatEUR(cents) {
  const euros = (cents / 100).toFixed(2).replace(".", ",");
  return `${euros} €`;
}

export function daysSince(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

// ---------------------------------------------------------------------------
// Qonto export (email de collecte) — envoi PDF via Edge Function "send-invoice"
// ---------------------------------------------------------------------------

export async function markInvoiceQontoSentInDB(orderId) {
  const idStr = String(orderId);
  const isDbId = /^\d+$/.test(idStr);
  const nowIso = new Date().toISOString();

  if (!isDbId) {
    setInvoiceQontoSentAt(orderId, nowIso);
    return { ok: true, localOnly: true };
  }

  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };
  const a = await assertAdmin({ client });
  if (!a.ok) return { ok: false, error: a.error || "Accès refusé." };

  const { error } = await client
    .from("orders")
    .update({ invoice_qonto_sent_at: nowIso })
    .eq("id", Number(orderId));

  if (error) return { ok: false, error: error.message };

  await refreshOrdersFromDB().catch(() => {});
  return { ok: true };
}

export async function sendInvoiceToQonto({ orderId, qontoEmail, filename, pdfBase64, subject }) {
  const client = supabase();
  if (!client) return { ok: false, error: "Supabase non configuré." };

  const a = await assertAdmin({ client });
  if (!a.ok) return { ok: false, error: a.error || "Accès refusé." };

  try {
    const { data, error } = await client.functions.invoke("send-invoice", {
      body: { orderId, qontoEmail, filename, pdfBase64, subject },
    });

    if (error) return { ok: false, error: error.message || "Envoi impossible." };
    if (data && data.ok) {
      await markInvoiceQontoSentInDB(orderId).catch(() => {});
      return { ok: true };
    }
    return { ok: false, error: data?.error || "Envoi impossible." };
  } catch (e) {
    return { ok: false, error: e?.message || "Envoi impossible." };
  }
}
