# Déploiement Netlify (Night Vision)

## 1) Lancer en local
```bash
npm install
npm run dev
```

## 2) Build
```bash
npm run build
```
Cela génère le dossier `dist/`.

## 3) Déployer sur Netlify
### Option A — Drag & Drop (le plus simple)
- Netlify → "Deploys" → Drag & Drop
- Glisse **le dossier `dist/`**

### Option B — Depuis Git
- Netlify build command : `npm run build`
- Publish directory : `dist`

## 4) Variables d'environnement
Si tu déploies depuis Git, configure dans Netlify :
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

## 5) SQL Supabase (stock + factures)
Dans Supabase → SQL Editor, colle le fichier :
- `SUPABASE_STOCK_AND_INVOICE.sql`
