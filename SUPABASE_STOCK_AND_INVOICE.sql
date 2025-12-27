-- NIGHT VISION — Stock + Facturation (Supabase/Postgres)
-- À coller dans Supabase → SQL Editor
--
-- Ce script :
-- 1) Empêche la création d'un order_item si le stock est insuffisant
-- 2) Décrémente le stock UNE SEULE FOIS quand une commande passe en PAID/SHIPPED
-- 3) Génère un numéro de facture (invoice_number) lors du passage en PAID/SHIPPED
--
-- IMPORTANT : adapte les noms de colonnes si besoin.

-- 0) Pré-requis
alter table public.orders add column if not exists stock_decremented boolean not null default false;

-- Champs facture (optionnels)
create sequence if not exists public.invoice_seq;
alter table public.orders add column if not exists invoice_number text;
alter table public.orders add column if not exists invoice_issued_at timestamptz;
alter table public.orders add column if not exists invoice_qonto_sent_at timestamptz;
-- invoice_issued_at = date de 1ère édition (1ère ouverture de la facture dans l'admin)

-- 1) Check stock AVANT insertion d'une ligne de commande
create or replace function public.check_stock_before_order_item()
returns trigger
language plpgsql
as $$
declare
  current_stock integer;
  found_ref text;
begin
  -- On tente d'abord par product_id (FK), sinon par product_ref (reference)
  select p.stock, p.reference
    into current_stock, found_ref
  from public.products p
  where (new.product_id is not null and p.id = new.product_id)
     or (new.product_id is null and p.reference = new.product_ref)
  limit 1;

  if current_stock is null then
    raise exception 'Unknown product for order item (product_ref=% product_id=%)', new.product_ref, new.product_id;
  end if;

  if current_stock < coalesce(new.qty, 0) then
    raise exception 'Insufficient stock for % (stock=% requested=%)', found_ref, current_stock, new.qty;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_check_stock_before_order_item on public.order_items;
create trigger trg_check_stock_before_order_item
before insert on public.order_items
for each row execute function public.check_stock_before_order_item();

-- 2) Décrémenter stock quand la commande passe à PAID/SHIPPED (UNE SEULE FOIS)
create or replace function public.decrement_stock_on_paid()
returns trigger
language plpgsql
as $$
begin
  if (tg_op = 'UPDATE') then
    if (new.status in ('PAID','SHIPPED'))
       and (old.status is distinct from new.status)
       and (coalesce(old.stock_decremented,false) = false)
    then
      -- Décrément stock
      update public.products p
      set stock = p.stock - oi.qty
      from public.order_items oi
      where oi.order_id = new.id
        and (
          (oi.product_id is not null and p.id = oi.product_id)
          or (oi.product_id is null and p.reference = oi.product_ref)
        );

      -- Marqueur anti double-décrément
      update public.orders set stock_decremented = true where id = new.id;

      -- Génération numéro facture si vide
      if new.invoice_number is null or length(trim(new.invoice_number)) = 0 then
        update public.orders
        set invoice_number = 'NV-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.invoice_seq')::text,6,'0')
        where id = new.id;
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_decrement_stock_on_paid on public.orders;
create trigger trg_decrement_stock_on_paid
after update of status on public.orders
for each row execute function public.decrement_stock_on_paid();

-- 3) (Optionnel) Empêcher stock négatif
DO $$
BEGIN
  ALTER TABLE public.products ADD CONSTRAINT products_stock_non_negative CHECK (stock >= 0);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
