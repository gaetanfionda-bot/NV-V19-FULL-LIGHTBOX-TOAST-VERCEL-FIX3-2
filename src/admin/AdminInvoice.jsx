import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { COMPANY, formatAddress } from "../lib/company.js";
import { jsPDF } from "jspdf";
import { formatEUR, getOrders, refreshOrdersFromDB, markInvoiceIssuedInDB, sendInvoiceToQonto } from "../lib/store.js";

function safeDate(iso) {
  try {
    return new Date(iso).toLocaleDateString();
  } catch {
    return "";
  }
}

function makeInvoiceNumber(order) {
  const id = String(order?.id || "");
  // Si la DB fournit déjà un numéro, on l'utilise
  if (order?.invoiceNumber) return String(order.invoiceNumber);
  // Fallback simple (à remplacer par un numérotage comptable via DB)
  const d = safeDate(order?.createdAt || new Date().toISOString()).replace(/\//g, "");
  return `NV-${d}-${id}`;
}

export default function AdminInvoice() {
  const { id } = useParams();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    refreshOrdersFromDB().finally(() => setTick((x) => x + 1));
  }, []);

  const order = useMemo(() => {
    const list = getOrders();
    const arr = Array.isArray(list) ? list : [];
    return arr.find((o) => String(o?.id) === String(id)) || null;
  }, [id, tick]);

  const statusNorm = String(order?.status || "PENDING").toUpperCase();
  const isInvoiceEligible = statusNorm === "PAID" || statusNorm === "SHIPPED";

  const [qontoEmail, setQontoEmail] = useState(() => {
    try {
      return String(localStorage.getItem("nv_qonto_email") || "").trim();
    } catch {
      return "";
    }
  });
  const [autoQonto, setAutoQonto] = useState(() => {
    try {
      const v = localStorage.getItem("nv_qonto_auto");
      return v === null ? true : v === "1";
    } catch {
      return true;
    }
  });
  const [qontoSending, setQontoSending] = useState(false);
  const [qontoMsg, setQontoMsg] = useState("");
  const autoSentRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem("nv_qonto_email", qontoEmail || "");
    } catch {}
  }, [qontoEmail]);

  useEffect(() => {
    try {
      localStorage.setItem("nv_qonto_auto", autoQonto ? "1" : "0");
    } catch {}
  }, [autoQonto]);

  const buildInvoicePdf = () => {
    const invoiceNumber = makeInvoiceNumber(order);
    const filename = `FACTURE_${invoiceNumber}.pdf`;
    const subject = `Facture ${invoiceNumber} - ${COMPANY.name}`;

    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 40;

    // Header (entreprise)
    let y = 50;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(String(COMPANY.name || "Night Vision"), margin, y);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    y += 16;
    const addrLines = String(formatAddress(COMPANY) || "").split("\n").filter(Boolean);
    addrLines.forEach((l) => {
      doc.text(l, margin, y);
      y += 12;
    });

    // Header (facture à droite)
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(`FACTURE ${invoiceNumber}`, pageW - margin, 50, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Date : ${safeDate(order?.createdAt)}`, pageW - margin, 66, { align: "right" });
    if (order?.id) doc.text(`Commande : ${order.id}`, pageW - margin, 80, { align: "right" });

    y = Math.max(y + 10, 120);

    // Client
    doc.setFont("helvetica", "bold");
    doc.text("Facturé à :", margin, y);
    y += 14;

    doc.setFont("helvetica", "normal");
    const cust = order?.customer || {};
    const custLines = [
      String(cust.name || "Client"),
      cust.email ? String(cust.email) : "",
      cust.phone ? String(cust.phone) : "",
      cust.address ? String(cust.address) : "",
    ].filter(Boolean);

    custLines.forEach((l) => {
      doc.text(l, margin, y);
      y += 12;
    });

    y += 14;

    // Tableau lignes
    const colProduct = margin;
    const colQty = pageW - 220;
    const colUnit = pageW - 140;
    const colTotal = pageW - margin;

    doc.setFont("helvetica", "bold");
    doc.text("Produit", colProduct, y);
    doc.text("Qté", colQty, y, { align: "right" });
    doc.text("PU", colUnit, y, { align: "right" });
    doc.text("Total", colTotal, y, { align: "right" });

    y += 8;
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageW - margin, y);
    y += 16;

    doc.setFont("helvetica", "normal");
    const arr = Array.isArray(order?.lines) ? order.lines : [];
    const safe = (v) => (v === null || v === undefined ? "" : String(v));
    const clampText = (t, max = 60) => (t.length > max ? t.slice(0, max - 1) + "…" : t);

    for (const l of arr) {
      const name = clampText(safe(l?.name || l?.ref || "Produit"), 60);
      const qty = Math.max(0, Math.floor(Number(l?.qty) || 0));
      const priceCents = Number(l?.priceCents || 0);
      const lineTotalCents = Number(l?.lineTotalCents || priceCents * qty);

      doc.text(name, colProduct, y);
      doc.text(String(qty), colQty, y, { align: "right" });
      doc.text(formatEUR(priceCents), colUnit, y, { align: "right" });
      doc.text(formatEUR(lineTotalCents), colTotal, y, { align: "right" });
      y += 14;

      if (y > pageH - 160) {
        doc.addPage();
        y = 60;
      }
    }

    // Totaux
    y += 10;
    doc.setFont("helvetica", "bold");
    doc.text(`Sous-total : ${formatEUR(order?.subtotalCents || 0)}`, pageW - margin, y, { align: "right" });
    y += 14;
    const ship = Number(order?.shippingCents || 0);
    doc.text(`Livraison : ${ship === 0 ? "Offerte" : formatEUR(ship)}`, pageW - margin, y, { align: "right" });
    y += 18;
    doc.setFontSize(14);
    doc.text(`Total : ${formatEUR(order?.totalCents || 0)}`, pageW - margin, y, { align: "right" });

    const base64 = (doc.output("datauristring").split(",")[1] || "").trim();
    return { base64, filename, subject };
  };

  const doSendQonto = async ({ manual } = { manual: false }) => {
    if (!order) return;
    if (!isInvoiceEligible) {
      setQontoMsg("Facture disponible uniquement quand la commande est PAYÉE/EXPÉDIÉE.");
      return;
    }
    if (!qontoEmail && !manual) {
      setQontoMsg("Renseigne l'email de collecte Qonto (ou envoie manuellement).");
      return;
    }

    setQontoSending(true);
    setQontoMsg("Envoi en cours…");

    try {
      const { base64, filename, subject } = buildInvoicePdf();
      const res = await sendInvoiceToQonto({
        orderId: order.id,
        qontoEmail: qontoEmail || undefined,
        filename,
        pdfBase64: base64,
        subject,
      });

      if (res?.ok) {
        setQontoMsg("✅ Facture envoyée à Qonto.");
        autoSentRef.current = true;
      } else {
        setQontoMsg(`❌ ${res?.error || "Envoi impossible."}`);
      }
    } catch (e) {
      setQontoMsg(`❌ ${e?.message || "Envoi impossible."}`);
    } finally {
      setQontoSending(false);
      refreshOrdersFromDB().finally(() => setTick((x) => x + 1));
    }
  };

  // Auto-export (1 seule fois) si activé + email présent + non déjà exporté
  useEffect(() => {
    if (!order) return;
    if (!isInvoiceEligible) return;
    if (!autoQonto) return;
    if (autoSentRef.current) return;
    if (order.invoiceQontoSentAt) return;
    if (!qontoEmail) return;

    autoSentRef.current = true;
    doSendQonto({ manual: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.invoiceQontoSentAt, isInvoiceEligible, autoQonto, qontoEmail]);


  // Marque la facture comme "éditée" (1ère ouverture) pour la compta
  useEffect(() => {
    if (!order) return;
    if (!isInvoiceEligible) return;
    if (order.invoiceIssuedAt) return;

    markInvoiceIssuedInDB(order.id)
      .catch(() => {})
      .finally(() => {
        refreshOrdersFromDB().finally(() => setTick((x) => x + 1));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.invoiceIssuedAt, isInvoiceEligible]);


  if (!order) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-wide">Facture</h1>
          <Link
            to="/admin/orders"
            className="px-3 py-2 rounded-lg border border-white/15 hover:border-white/30 text-sm"
          >
            Retour
          </Link>
        </div>
        <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-6 text-white/70">
          Commande introuvable. Rafraîchis les commandes puis réessaie.
        </div>
      </div>
    );
  }

  
  if (!isInvoiceEligible) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Facture</h1>
          <Link
            to="/admin/orders"
            className="px-3 py-2 rounded-lg border border-white/15 hover:border-white/30 text-sm"
          >
            ← Retour commandes
          </Link>
        </div>
        <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4 text-white/80">
          La facture n&apos;est disponible que lorsque la commande est <b>PAID</b> ou <b>SHIPPED</b>.
          <div className="mt-2 text-sm text-white/60">
            Statut actuel : <span className="text-white">{statusNorm}</span>
          </div>
        </div>
      </div>
    );
  }

const invoiceNumber = makeInvoiceNumber(order);
  const issueDate = order?.invoiceIssuedAt ? safeDate(order.invoiceIssuedAt) : safeDate(new Date().toISOString());

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-start md:items-center justify-between gap-3 flex-col md:flex-row no-print">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-wide">Facture</h1>
          <div className="text-sm text-white/55 mt-1">Commande : <span className="font-mono">{order.id}</span></div>
        </div>
        <div className="flex flex-col gap-2 items-start md:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-white/60">Email collecte Qonto</span>
            <input
              value={qontoEmail}
              onChange={(e) => setQontoEmail(e.target.value)}
              placeholder="ex: xxx@upload.qonto.com"
              className="px-3 py-2 rounded-lg border border-white/15 bg-black/20 text-sm text-white placeholder:text-white/30 w-[260px] max-w-full"
            />
            <label className="flex items-center gap-2 text-xs text-white/60 select-none">
              <input
                type="checkbox"
                checked={autoQonto}
                onChange={(e) => setAutoQonto(e.target.checked)}
              />
              Auto-export
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/admin/orders"
              className="px-3 py-2 rounded-lg border border-white/15 hover:border-white/30 text-sm"
            >
              Retour commandes
            </Link>
            <button
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-white text-black font-semibold hover:bg-white/90"
            >
              Imprimer / PDF
            </button>
            <button
              onClick={() => doSendQonto({ manual: true })}
              disabled={!isInvoiceEligible || qontoSending}
              className="px-4 py-2 rounded-lg border border-white/20 hover:border-white/35 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              title={!isInvoiceEligible ? "Disponible uniquement quand la commande est PAYÉE/EXPÉDIÉE" : ""}
            >
              {qontoSending ? "Envoi…" : "Envoyer à Qonto"}
            </button>
          </div>

          {qontoMsg ? <div className="text-xs text-white/60">{qontoMsg}</div> : null}
          {order.invoiceQontoSentAt ? (
            <div className="text-[11px] text-white/45">
              Export Qonto : {new Date(order.invoiceQontoSentAt).toLocaleString()}
            </div>
          ) : null}
        </div>
      </div>

      {/* INVOICE */}
      <div className="invoice-print mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="flex items-start justify-between gap-6 flex-col md:flex-row">
          <div className="min-w-0">
            <div className="text-xl font-semibold text-white">{COMPANY.name}</div>
            <div className="text-sm text-white/70 whitespace-pre-line mt-1">{formatAddress(COMPANY.addressLines)}</div>
            <div className="text-sm text-white/70 mt-2">
              {COMPANY.email ? <>Email : {COMPANY.email}<br /></> : null}
              {COMPANY.phone ? <>Tél : {COMPANY.phone}<br /></> : null}
              {COMPANY.siret ? <>SIRET : {COMPANY.siret}<br /></> : null}
              {COMPANY.vat ? <>TVA : {COMPANY.vat}<br /></> : null}
            </div>
          </div>

          <div className="shrink-0 text-sm text-white/70">
            <div className="text-white font-semibold">FACTURE</div>
            <div className="mt-2">N° : <span className="font-mono text-white">{invoiceNumber}</span></div>
            <div>Date : <span className="text-white">{issueDate}</span></div>
            <div className="mt-2">Statut : <span className="text-white">{String(order.status || "PENDING")}</span></div>
          </div>
        </div>

        <div className="mt-6 grid md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="text-sm font-semibold text-white">Facturer à</div>
            <div className="mt-2 text-sm text-white/80 normal-case whitespace-pre-line">
              {order.customer?.name || "Client"}
              {order.customer?.email ? `\n${order.customer.email}` : ""}
              {order.customer?.phone ? `\n${order.customer.phone}` : ""}
              {order.customer?.address ? `\n${order.customer.address}` : ""}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="text-sm font-semibold text-white">Infos</div>
            <div className="mt-2 text-sm text-white/70 normal-case">
              <div>Commande créée le : <span className="text-white">{safeDate(order.createdAt)}</span></div>
              <div className="mt-1">Paiement : <span className="text-white">(à compléter)</span></div>
              <div className="mt-1">Livraison : <span className="text-white">(à compléter)</span></div>
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-white/10 overflow-hidden">
          <div className="grid grid-cols-[1fr,80px,110px,130px] bg-white/5 text-sm text-white/70 px-3 py-2">
            <div>Article</div>
            <div className="text-right">Qté</div>
            <div className="text-right">PU</div>
            <div className="text-right">Total</div>
          </div>
          <div className="divide-y divide-white/10">
            {(order.lines || []).map((l, idx) => (
              <div key={idx} className="grid grid-cols-[1fr,80px,110px,130px] items-center gap-2 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">{l?.name || "Produit"}</div>
                  {(l?.productRef || l?.productId) ? (
                    <div className="text-xs text-white/50 font-mono truncate">{String(l.productRef || l.productId)}</div>
                  ) : null}
                </div>
                <div className="text-right text-white/80">{Number(l?.qty) || 0}</div>
                <div className="text-right text-white/80">{formatEUR(l?.priceCents || 0)}</div>
                <div className="text-right">{formatEUR(l?.lineTotalCents || 0)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <div className="w-full md:w-[380px] space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <div className="text-white/70">Sous-total</div>
              <div className="font-semibold">{formatEUR(order.subtotalCents || 0)}</div>
            </div>
            <div className="flex items-center justify-between">
              <div className="text-white/70">Livraison</div>
              <div className="font-semibold">{(order.shippingCents || 0) === 0 ? "Offerte" : formatEUR(order.shippingCents || 0)}</div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <div className="text-white/70">Total</div>
              <div className="text-xl font-semibold">{formatEUR(order.totalCents || 0)}</div>
            </div>
          </div>
        </div>

        {order.note ? (
          <div className="mt-6 text-sm text-white/60 normal-case">
            <div className="font-semibold text-white/80">Note</div>
            <div className="mt-1">{order.note}</div>
          </div>
        ) : null}

        <div className="mt-8 text-xs text-white/45 normal-case">
          À personnaliser (mentions TVA, conditions de règlement, pénalités de retard, etc.).
        </div>
      </div>
    </div>
  );
}
