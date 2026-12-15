-- اسکریپت کامل و بی‌خطر برای به‌روزرسانی دیتابیس (مراحل ۳ تا ۷). چندبار اجرا کردنش مشکلی ایجاد نمی‌کند.
alter table cases add column if not exists next_action text;
alter table cases add column if not exists case_type text not null default 'حقوقی';
alter table cases add column if not exists starred boolean not null default false;
alter table payments add column if not exists account_id uuid;
alter table tasks add column if not exists category text not null default 'other';
create table if not exists settings (user_id uuid primary key default auth.uid() references auth.users on delete cascade, income_target bigint not null default 0);
alter table settings add column if not exists life_budget bigint not null default 0;
alter table settings add column if not exists wake_target text not null default '06:00';
alter table settings add column if not exists bed_target text not null default '23:00';
alter table settings add column if not exists content_target int not null default 12;
alter table settings add column if not exists reminder_days int not null default 3;
create table if not exists accounts (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, kind text not null default 'bank', opening bigint not null default 0, archived boolean not null default false, created_at timestamptz not null default now());
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payments_account_fk') then
    alter table payments add constraint payments_account_fk foreign key (account_id) references accounts(id) on delete set null;
  end if; end $$;
create table if not exists notes (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, body text, category text not null default 'personal', case_id uuid references cases on delete set null, created_at timestamptz not null default now());
alter table notes add column if not exists color text not null default '';
alter table notes add column if not exists pinned boolean not null default false;
alter table notes add column if not exists tags text[] not null default '{}';
alter table notes add column if not exists checklist jsonb not null default '[]';
alter table notes add column if not exists client_id uuid references clients on delete set null;
alter table notes add column if not exists updated_at timestamptz not null default now();
create table if not exists goals (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, period text not null default 'weekly', progress int not null default 0, created_at timestamptz not null default now());
alter table goals add column if not exists done boolean not null default false;
alter table goals add column if not exists category text not null default 'personal';
alter table goals add column if not exists due_date date;
create table if not exists content_items (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, kind text not null default 'post', publish_date date, status text not null default 'idea');
alter table content_items drop constraint if exists content_items_status_check;
alter table content_items drop constraint if exists content_items_kind_check;
alter table content_items add column if not exists platform text not null default 'instagram';
alter table content_items add column if not exists views int not null default 0;
alter table content_items add column if not exists likes int not null default 0;
alter table content_items add column if not exists comments int not null default 0;
alter table content_items add column if not exists saves int not null default 0;
alter table content_items add column if not exists leads int not null default 0;
alter table content_items add column if not exists notes text;
create table if not exists products (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, status text not null default 'draft', price bigint not null default 0, sold int not null default 0);
create table if not exists expenses (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, amount bigint not null check (amount > 0), spent_at date not null default current_date);
create table if not exists hearings (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  case_id uuid not null references cases on delete cascade, kind text not null default 'hearing', date date not null, note text);
alter table hearings add column if not exists time text;
alter table hearings add column if not exists done boolean not null default false;
alter table hearings drop constraint if exists hearings_kind_check;
alter table hearings add constraint hearings_kind_check check (kind in ('hearing','turn','deadline'));
create table if not exists ledger (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null default 'expense', scope text not null default 'life', category text not null default 'سایر', title text, amount bigint not null check (amount > 0),
  spent_at date not null default current_date, created_at timestamptz not null default now());
alter table ledger add column if not exists account_id uuid references accounts on delete set null;
alter table ledger add column if not exists to_account_id uuid references accounts on delete set null;
alter table ledger add column if not exists client_id uuid references clients on delete set null;
alter table ledger drop constraint if exists ledger_kind_check;
alter table ledger add constraint ledger_kind_check check (kind in ('income','expense','transfer'));
create table if not exists health_logs (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null, bed_time text, wake_time text, exercise_min int not null default 0, exercise_type text, unique (user_id, day));
create table if not exists ads (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, platform text not null default 'دیوار', url text, status text not null default 'active', posted_at date, renew_at date, cost bigint not null default 0, leads int not null default 0, notes text);
create table if not exists social_stats (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null default current_date, platform text not null default 'instagram', followers int not null default 0, visits int not null default 0,
  leads int not null default 0, sales int not null default 0, revenue bigint not null default 0, unique (user_id, day, platform));
create table if not exists case_events (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  case_id uuid not null references cases on delete cascade, kind text not null default 'done', text text not null, date date not null default current_date, done boolean not null default false, created_at timestamptz not null default now());
alter table routines add column if not exists freq text not null default 'permanent';
alter table routines add column if not exists weekdays int[] not null default '{}';
alter table routines add column if not exists month_day int;
alter table routines add column if not exists on_date date;
alter table routines add column if not exists grp text not null default 'general';
alter table routines drop constraint if exists routines_grp_check;
alter table routines add constraint routines_grp_check check (grp in ('general','worship'));
create table if not exists focus_sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid references tasks on delete set null, title text, minutes int not null, completed boolean not null default true, started_at timestamptz not null default now());
create table if not exists loa_logs (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  practice text not null, day date not null default current_date, text text, created_at timestamptz not null default now());
create table if not exists wishes (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, detail text, status text not null default 'active', manifested_at date, created_at timestamptz not null default now());
create table if not exists pay_reminders (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  contract_id uuid not null references fee_contracts on delete cascade, date date not null, amount bigint not null default 0, note text, done boolean not null default false);
do $$ declare t text; begin
  foreach t in array array['settings','accounts','notes','goals','content_items','products','expenses','hearings','ledger','health_logs','ads','social_stats','case_events','focus_sessions','loa_logs','wishes','pay_reminders'] loop
    execute format('alter table %I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'own_rows') then
      execute format('create policy "own_rows" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    end if;
  end loop; end $$;
insert into storage.buckets (id, name, public) values ('backups', 'backups', false) on conflict (id) do nothing;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'backups_select') then
    create policy "backups_select" on storage.objects for select to authenticated using (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'backups_insert') then
    create policy "backups_insert" on storage.objects for insert to authenticated with check (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'backups_delete') then
    create policy "backups_delete" on storage.objects for delete to authenticated using (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text); end if;
end $$;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on payment_history from authenticated;
-- ===== به‌روزرسانی مرحله ۸: دسته‌ها، اقساط من، اهداف حرفه‌ای، شروع حسابداری =====
alter table settings add column if not exists acc_start date;
insert into settings (user_id, acc_start) select id, current_date from auth.users on conflict (user_id) do update set acc_start = coalesce(settings.acc_start, current_date);
create table if not exists categories (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null default 'expense', name text not null, icon text not null default '📦', scope text not null default 'life', budget bigint not null default 0, sort int not null default 0);
create table if not exists loans (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, lender text, total bigint not null default 0, notes text, created_at timestamptz not null default now());
create table if not exists loan_items (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  loan_id uuid not null references loans on delete cascade, seq int not null default 1, due_date date not null, amount bigint not null default 0, paid boolean not null default false, paid_at date, note text);
alter table goals add column if not exists steps jsonb not null default '[]';
alter table goals add column if not exists target numeric not null default 0;
alter table goals add column if not exists current numeric not null default 0;
alter table goals add column if not exists unit text;
alter table goals add column if not exists priority int not null default 2;
alter table payments drop constraint if exists payments_contract_id_fkey;
alter table payments add constraint payments_contract_id_fkey foreign key (contract_id) references fee_contracts(id) on delete cascade;
do $$ declare t text; begin
  foreach t in array array['categories','loans','loan_items'] loop
    execute format('alter table %I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'own_rows') then
      execute format('create policy "own_rows" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    end if;
  end loop; end $$;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on payment_history from authenticated;


-- ===== اصلاحیه ضروری: حذف امن قرارداد و ثبت تاریخچه پرداخت =====
-- در DELETE نباید به NEW ارجاع داده شود؛ این خطا می‌توانست حذف قرارداد را متوقف کند.
create or replace function log_payment_change() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_payment_id uuid;
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'INSERT' then
    v_user_id := new.user_id;
    v_payment_id := new.id;
    v_new := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_user_id := new.user_id;
    v_payment_id := new.id;
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
  else
    v_user_id := old.user_id;
    v_payment_id := old.id;
    v_old := to_jsonb(old);
  end if;

  insert into payment_history(user_id, payment_id, action, old_row, new_row)
  values (v_user_id, v_payment_id, tg_op, v_old, v_new);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_payment_history on payments;
create trigger trg_payment_history
after insert or update or delete on payments
for each row execute function log_payment_change();

-- حذف قرارداد باید پرداخت‌های مرتبط را نیز به‌صورت cascade حذف کند.
alter table payments drop constraint if exists payments_contract_id_fkey;
alter table payments
  add constraint payments_contract_id_fkey
  foreign key (contract_id) references fee_contracts(id) on delete cascade;

-- جلوگیری از نمایش موجودی ساختگیِ تراکنش‌هایی که به هیچ حسابی تخصیص ندارند.
-- داده‌ها حذف نمی‌شوند؛ فقط در محاسبه موجودی حساب‌ها لحاظ نخواهند شد.
