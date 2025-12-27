// supabase/functions/send-invoice/index.ts
// Envoi d'une facture (PDF base64) vers l'email de collecte Qonto via Resend.
// Déploiement possible directement depuis le Dashboard Supabase (sans CLI).

import { Resend } from "npm:resend@4.0.0";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse(405, { ok: false, error: "Méthode non autorisée" });

  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return jsonResponse(401, { ok: false, error: "Non authentifié" });

  let payload: any = null;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse(400, { ok: false, error: "JSON invalide" });
  }

  const qontoEmail = String(payload?.qontoEmail || Deno.env.get("QONTO_COLLECT_EMAIL") || "").trim();
  const filename = String(payload?.filename || "facture.pdf").trim();
  const pdfBase64 = String(payload?.pdfBase64 || "").trim();
  const subject = String(payload?.subject || "Facture").trim();

  if (!qontoEmail) return jsonResponse(400, { ok: false, error: "Email Qonto manquant" });
  if (!pdfBase64) return jsonResponse(400, { ok: false, error: "PDF manquant" });

  const resendKey = Deno.env.get("RESEND_API_KEY") || "";
  const from = (Deno.env.get("RESEND_FROM") || Deno.env.get("FROM_EMAIL") || "").trim();
  if (!resendKey) return jsonResponse(500, { ok: false, error: "RESEND_API_KEY manquante" });
  if (!from) return jsonResponse(500, { ok: false, error: "RESEND_FROM/FROM_EMAIL manquante" });

  // Check admin via RLS: admin_users allowlist (doit exister + RLS actif)
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const supabaseAnonKey =
    Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ||
    "";

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(500, { ok: false, error: "SUPABASE_URL / SUPABASE_ANON_KEY manquantes" });
  }

  const sb = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });

  const { data: adminRows, error: adminErr } = await sb
    .from("admin_users")
    .select("user_id")
    .limit(1);

  if (adminErr) return jsonResponse(500, { ok: false, error: adminErr.message });
  if (!adminRows || adminRows.length === 0) return jsonResponse(403, { ok: false, error: "Accès refusé (admin)" });

  try {
    const resend = new Resend(resendKey);

    const html = `
      <div style="font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Arial;line-height:1.5">
        <p>Bonjour,</p>
        <p>Voici la facture en pièce jointe.</p>
        <p style="color:#666;font-size:12px">Envoyé automatiquement depuis Night Vision.</p>
      </div>
    `;

    const result = await resend.emails.send({
      from,
      to: [qontoEmail],
      subject,
      html,
      attachments: [
        {
          filename,
          content: pdfBase64,
        },
      ],
    });

    if ((result as any)?.error) {
      return jsonResponse(502, { ok: false, error: String((result as any).error) });
    }

    return jsonResponse(200, { ok: true });
  } catch (e) {
    return jsonResponse(500, { ok: false, error: (e as any)?.message || "Envoi impossible" });
  }
});
