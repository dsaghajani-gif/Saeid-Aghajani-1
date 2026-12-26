-- حساب‌یار: ساختار اولیه دیتابیس Supabase
-- این اسکریپت را فقط در یک پروژه/اسکیما جداگانه اجرا کن؛ جدول‌های برنامه قبلی را حذف نمی‌کند.

create extension if not exists pgcrypto;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('bank', 'cash', 'gold')),
  bank_name text,
  balance_toman numeric(20,0) not null default 0,
  balance_gold_sot bigint not null default 0,
  gold_price_per_gram_toman numeric(20,0) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_nonnegative_balance check (balance_toman >= 0 and balance_gold_sot >= 0)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  counter_account_id uuid references public.accounts(id) on delete restrict,
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  amount_toman numeric(20,0) not null default 0 check (amount_toman >= 0),
  gold_sot bigint not null default 0 check (gold_sot >= 0),
  category text not null default 'سایر',
  description text not null default '',
  transaction_date date not null default current_date,
  jalali_date text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transfer_has_destination check (
    (kind = 'transfer' and counter_account_id is not null and counter_account_id <> account_id)
    or (kind <> 'transfer' and counter_account_id is null)
  )
);

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  asset_type text not null default 'سایر',
  location text not null default '',
  description text not null default '',
  area_sqm numeric(14,2),
  value_toman numeric(20,0) not null default 0 check (value_toman >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounts_user_id_idx on public.accounts(user_id);
create index if not exists transactions_user_date_idx on public.transactions(user_id, transaction_date desc);
create index if not exists transactions_user_jalali_idx on public.transactions(user_id, jalali_date);
create index if not exists assets_user_id_idx on public.assets(user_id);

-- هر تغییر تراکنش، موجودی منبع را در دیتابیس به‌صورت اتمیک اصلاح می‌کند.
create or replace function public.apply_account_movement(
  p_account_id uuid,
  p_user_id uuid,
  p_sign integer,
  p_amount_toman numeric,
  p_gold_sot bigint
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind text;
begin
  select kind into v_kind
  from public.accounts
  where id = p_account_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'حساب انتخاب‌شده معتبر نیست یا متعلق به این کاربر نیست.';
  end if;

  if v_kind = 'gold' then
    update public.accounts
      set balance_gold_sot = balance_gold_sot + (p_sign * coalesce(p_gold_sot, 0)), updated_at = now()
      where id = p_account_id and user_id = p_user_id;
  else
    update public.accounts
      set balance_toman = balance_toman + (p_sign * coalesce(p_amount_toman, 0)), updated_at = now()
      where id = p_account_id and user_id = p_user_id;
  end if;

  if exists (
    select 1 from public.accounts
    where id = p_account_id and user_id = p_user_id
      and (balance_toman < 0 or balance_gold_sot < 0)
  ) then
    raise exception 'موجودی حساب برای این تراکنش کافی نیست.';
  end if;
end;
$$;

create or replace function public.sync_transaction_balances()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' or tg_op = 'UPDATE' then
    if old.kind = 'transfer' then
      perform public.apply_account_movement(old.account_id, old.user_id, 1, old.amount_toman, old.gold_sot);
      perform public.apply_account_movement(old.counter_account_id, old.user_id, -1, old.amount_toman, old.gold_sot);
    elsif old.kind = 'income' then
      perform public.apply_account_movement(old.account_id, old.user_id, -1, old.amount_toman, old.gold_sot);
    else
      perform public.apply_account_movement(old.account_id, old.user_id, 1, old.amount_toman, old.gold_sot);
    end if;
  end if;

  if tg_op = 'INSERT' or tg_op = 'UPDATE' then
    if new.kind = 'transfer' then
      perform public.apply_account_movement(new.account_id, new.user_id, -1, new.amount_toman, new.gold_sot);
      perform public.apply_account_movement(new.counter_account_id, new.user_id, 1, new.amount_toman, new.gold_sot);
    elsif new.kind = 'income' then
      perform public.apply_account_movement(new.account_id, new.user_id, 1, new.amount_toman, new.gold_sot);
    else
      perform public.apply_account_movement(new.account_id, new.user_id, -1, new.amount_toman, new.gold_sot);
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists transactions_balance_sync on public.transactions;
create trigger transactions_balance_sync
after insert or update or delete on public.transactions
for each row execute function public.sync_transaction_balances();

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists accounts_set_updated_at on public.accounts;
create trigger accounts_set_updated_at before update on public.accounts for each row execute function public.set_updated_at();
drop trigger if exists transactions_set_updated_at on public.transactions;
create trigger transactions_set_updated_at before update on public.transactions for each row execute function public.set_updated_at();
drop trigger if exists assets_set_updated_at on public.assets;
create trigger assets_set_updated_at before update on public.assets for each row execute function public.set_updated_at();

alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.assets enable row level security;

drop policy if exists "accounts_select_own" on public.accounts;
create policy "accounts_select_own" on public.accounts for select to authenticated using (auth.uid() = user_id);
drop policy if exists "accounts_insert_own" on public.accounts;
create policy "accounts_insert_own" on public.accounts for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "accounts_update_own" on public.accounts;
create policy "accounts_update_own" on public.accounts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "accounts_delete_own" on public.accounts;
create policy "accounts_delete_own" on public.accounts for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions for select to authenticated using (auth.uid() = user_id);
drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions for insert to authenticated with check (
  auth.uid() = user_id
  and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = auth.uid())
  and (counter_account_id is null or exists (select 1 from public.accounts a where a.id = counter_account_id and a.user_id = auth.uid()))
);
drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions for update to authenticated using (auth.uid() = user_id) with check (
  auth.uid() = user_id
  and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = auth.uid())
  and (counter_account_id is null or exists (select 1 from public.accounts a where a.id = counter_account_id and a.user_id = auth.uid()))
);
drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "assets_select_own" on public.assets;
create policy "assets_select_own" on public.assets for select to authenticated using (auth.uid() = user_id);
drop policy if exists "assets_insert_own" on public.assets;
create policy "assets_insert_own" on public.assets for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "assets_update_own" on public.assets;
create policy "assets_update_own" on public.assets for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "assets_delete_own" on public.assets;
create policy "assets_delete_own" on public.assets for delete to authenticated using (auth.uid() = user_id);

-- دسترسی جدول‌ها فقط برای کاربران واردشده مجاز است؛ سیاست‌های RLS مالکیت هر ردیف را کنترل می‌کنند.
grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.assets to authenticated;

-- این تابع فقط از طریق trigger استفاده می‌شود و نباید به‌صورت RPC عمومی فراخوانی شود.
revoke all on function public.apply_account_movement(uuid, uuid, integer, numeric, bigint) from public, anon, authenticated;
revoke all on function public.sync_transaction_balances() from public, anon, authenticated;

-- برای دریافت تغییرات لحظه‌ای در رابط کاربری، این سه جدول را در Supabase > Database > Publications > supabase_realtime فعال کن.
