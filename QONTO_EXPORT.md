# Export automatique des factures vers Qonto (email de collecte)

Objectif : envoyer automatiquement la facture (PDF) vers l’adresse email de collecte Qonto.

## 1) Récupérer l’adresse email de collecte Qonto
Dans Qonto (web ou mobile), copie ton **adresse de transfert / email de collecte** (adresse personnalisée).

## 2) Préparer Resend (envoi email)
1. Crée une clé API Resend
2. Configure un expéditeur `from` valide (domaine vérifié)

## 3) Déployer la Supabase Edge Function (sans CLI)
Dans Supabase → **Edge Functions** :
- Crée une fonction `send-invoice`
- Colle le code du fichier : `supabase/functions/send-invoice/index.ts`
- Déploie

### Secrets à ajouter (Supabase → Project Settings → Secrets)
- `RESEND_API_KEY` = ta clé Resend
- `RESEND_FROM` = ex: `Night Vision <factures@ton-domaine.fr>`
- `QONTO_COLLECT_EMAIL` = ton email de collecte Qonto (optionnel si tu le saisis dans l’admin)
- `SUPABASE_URL` et `SUPABASE_ANON_KEY` (si non déjà fournis automatiquement)

## 4) SQL (optionnel mais conseillé)
Le fichier `SUPABASE_STOCK_AND_INVOICE.sql` ajoute un champ :
- `invoice_qonto_sent_at` (date d’export Qonto)

Colle le SQL dans Supabase → SQL Editor si ce n’est pas déjà fait.

## 5) Utilisation côté Admin
Dans l’écran **Facture** :
- Renseigne l’email Qonto (si pas défini côté secrets)
- Active/désactive **Auto-export**
- Clique **Envoyer à Qonto** (ou laisse l’auto-export faire)

> En local (`npm run dev`), l’envoi peut échouer si la fonction n’est pas déployée / si les secrets ne sont pas en place.
