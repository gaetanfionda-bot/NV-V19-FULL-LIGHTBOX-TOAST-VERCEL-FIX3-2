# Sécuriser l’Admin (Supabase)

## Ce qui a été fait dans le code
- Le mot de passe en dur et le `localStorage` ont été supprimés.
- L’accès `/admin` est maintenant protégé par :
  - **Supabase Auth** (email + mot de passe)
  - une allowlist via la table **`admin_users`** (voir SQL fourni)
- Route de login : **`/admin/login`**

> ⚠️ La vraie sécurité se fait côté DB (RLS). Le front empêche juste l’affichage.

## 1) Pré‑requis
Dans `.env` (ou dans les variables d’environnement Netlify) :
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

## 2) Créer un utilisateur Admin
Dans Supabase → **Authentication → Users** :
1) Crée (ou invite) un user avec ton **email**
2) Mets un **mot de passe** (ou fixe‑le via “Reset password”)
3) Récupère son **User ID** (UUID)

## 3) Appliquer la sécurité RLS
1) Ouvre Supabase → **SQL Editor**
2) Exécute le fichier : `SUPABASE_ADMIN_SECURITE.sql`
3) Ajoute ton user dans l’allowlist :

```sql
insert into public.admin_users (user_id, email)
values ('<TON_USER_ID_UUID>', '<ton_email>')
on conflict (user_id) do nothing;
```

## 4) Tester
- Va sur `/admin/login`
- Connecte‑toi
- Si tu n’es pas dans `admin_users`, tu verras “Accès refusé”.

## Option recommandé
Dans Supabase → Authentication → Settings :
- Désactive “Enable Signups” (si tu ne veux pas que n’importe qui puisse créer un compte).
