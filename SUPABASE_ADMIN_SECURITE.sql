-- NIGHT VISION — Sécurisation Admin (Supabase Auth + RLS)
--
-- Objectif:
-- 1) Connexion Admin via Supabase Auth (email+password)
-- 2) Allowlist des admins via table public.admin_users
-- 3) RLS sur produits/commandes/items + Storage pour empêcher toute modification publique
--
-- ✅ À exécuter dans Supabase (SQL Editor) en tant qu'owner.
--
-- IMPORTANT:
-- - Adapte les colonnes si tu as un schéma différent.
-- - Les politiques ci-dessous supposent les tables: public.products, public.orders, public.order_items
--   et un bucket Storage: product-images

-- ---------------------------------------------------------------------------
-- 1) Allowlist Admin
-- ---------------------------------------------------------------------------

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "admin_users read own row" on public.admin_users;
create policy "admin_users read own row"
  on public.admin_users
  for select
  to authenticated
  using (user_id = auth.uid());

-- Helper (inline) : est-admin
-- Utilisé dans les policies ci-dessous.

-- ---------------------------------------------------------------------------
-- 2) Products
-- ---------------------------------------------------------------------------

alter table public.products enable row level security;

-- Lecture publique: seulement les produits actifs
drop policy if exists "public read active products" on public.products;
create policy "public read active products"
  on public.products
  for select
  to anon, authenticated
  using (active = true);

-- Lecture complète pour admins
drop policy if exists "admins read all products" on public.products;
create policy "admins read all products"
  on public.products
  for select
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

-- Écriture réservée aux admins (insert/update/delete)
drop policy if exists "admins insert products" on public.products;
create policy "admins insert products"
  on public.products
  for insert
  to authenticated
  with check (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

drop policy if exists "admins update products" on public.products;
create policy "admins update products"
  on public.products
  for update
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

drop policy if exists "admins delete products" on public.products;
create policy "admins delete products"
  on public.products
  for delete
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- 3) Orders
-- ---------------------------------------------------------------------------

alter table public.orders enable row level security;

-- Création de commande (public)
drop policy if exists "anyone can create orders" on public.orders;
create policy "anyone can create orders"
  on public.orders
  for insert
  to anon, authenticated
  with check (true);

-- Lecture / modification réservées aux admins
drop policy if exists "admins read orders" on public.orders;
create policy "admins read orders"
  on public.orders
  for select
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

drop policy if exists "admins update orders" on public.orders;
create policy "admins update orders"
  on public.orders
  for update
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

-- Optionnel: empêcher delete sur orders (souvent une mauvaise idée)
-- drop policy if exists "admins delete orders" on public.orders;
-- create policy "admins delete orders" on public.orders for delete to authenticated using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- 4) Order items
-- ---------------------------------------------------------------------------

alter table public.order_items enable row level security;

-- Création items (public)
drop policy if exists "anyone can create order_items" on public.order_items;
create policy "anyone can create order_items"
  on public.order_items
  for insert
  to anon, authenticated
  with check (true);

-- Lecture réservée aux admins
drop policy if exists "admins read order_items" on public.order_items;
create policy "admins read order_items"
  on public.order_items
  for select
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

-- Update/delete réservés aux admins (souvent inutile)
drop policy if exists "admins update order_items" on public.order_items;
create policy "admins update order_items"
  on public.order_items
  for update
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

drop policy if exists "admins delete order_items" on public.order_items;
create policy "admins delete order_items"
  on public.order_items
  for delete
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- 5) Storage (product-images)
-- ---------------------------------------------------------------------------

-- Bucket (si pas déjà créé)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = excluded.public;

-- Lecture publique des images du bucket
-- (Si tu veux un bucket privé, retire cette policy et génère des URLs signées.)
drop policy if exists "public read product-images" on storage.objects;
create policy "public read product-images"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'product-images');

-- Upload/modif/suppression réservés aux admins
 drop policy if exists "admins insert product-images" on storage.objects;
create policy "admins insert product-images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (select 1 from public.admin_users au where au.user_id = auth.uid())
  );

 drop policy if exists "admins update product-images" on storage.objects;
create policy "admins update product-images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (select 1 from public.admin_users au where au.user_id = auth.uid())
  )
  with check (
    bucket_id = 'product-images'
    and exists (select 1 from public.admin_users au where au.user_id = auth.uid())
  );

 drop policy if exists "admins delete product-images" on storage.objects;
create policy "admins delete product-images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (select 1 from public.admin_users au where au.user_id = auth.uid())
  );
