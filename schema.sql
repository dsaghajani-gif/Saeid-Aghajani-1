-- مدیریت هوشمند من: اسکیمای Supabase
-- تاریخ‌ها میلادی ذخیره می‌شوند و در UI به شمسی نمایش داده می‌شوند. مبالغ بر حسب تومان (bigint).

create extension if not exists pgcrypto;

create table clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  full_name text not null,
  phone text,
  notes text,
  last_contact_at date,
  created_at timestamptz not null default now()
);

create table cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  client_id uuid not null references clients on delete restrict,
  case_number text,
  title text not null,
  opponent text,
  subject text,
  branch text,
  court text,
  archive_number text,
  status text not null default 'new'
    check (status in ('new','active','awaiting_hearing','awaiting_verdict','appeal','closed','archived')),
  registered_at date default current_date,
  notes text,
  created_at timestamptz not null default now()
);

-- مبلغ حق‌الوکاله فقط اینجا ذخیره می‌شود، نه در پرونده یا موکل
create table fee_contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  case_id uuid not null references cases on delete restrict,
  client_id uuid not null references clients on delete restrict,
  total_fee bigint not null check (total_fee >= 0),
  contract_date date not null default current_date,
  payment_mode text not null default 'installment' check (payment_mode in ('lump_sum','installment')),
  terms text,
  created_at timestamptz not null default now()
);

create table installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  contract_id uuid not null references fee_contracts on delete cascade,
  seq int not null,
  due_date date not null,
  amount bigint not null check (amount > 0),
  unique (contract_id, seq)
);

-- دریافتی‌ها: تنها منبع حقیقت برای مبلغ وصول‌شده
create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  contract_id uuid not null references fee_contracts on delete restrict,
  amount bigint not null check (amount > 0),
  paid_at date not null default current_date,
  method text not null default 'cash' check (method in ('cash','card_transfer','cheque','other')),
  reference_no text,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table payment_history (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  payment_id uuid not null,
  action text not null,
  old_row jsonb,
  new_row jsonb,
  changed_at timestamptz not null default now()
);

create table collection_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  contract_id uuid not null references fee_contracts on delete cascade,
  called_at timestamptz not null default now(),
  outcome text,
  next_followup date
);

-- ثبت سابقه تغییرات پرداخت (ویرایش و حذف نرم)
create or replace function log_payment_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into payment_history(user_id, payment_id, action, old_row, new_row)
  values (coalesce(new.user_id, old.user_id), coalesce(new.id, old.id), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger trg_payment_history
after insert or update or delete on payments
for each row execute function log_payment_change();

-- تخصیص خودکار دریافتی‌ها به اقساط به ترتیب سررسید (بدون ذخیره تکراری)
create view v_installment_status with (security_invoker = true) as
with paid as (
  select contract_id, coalesce(sum(amount),0) as total_paid
  from payments where deleted_at is null group by contract_id
), cum as (
  select i.*, sum(i.amount) over (partition by i.contract_id order by i.due_date, i.seq) as cum_end
  from installments i
)
select c.id, c.user_id, c.contract_id, c.seq, c.due_date, c.amount,
  greatest(0, least(c.amount, coalesce(p.total_paid,0) - (c.cum_end - c.amount))) as paid_amount,
  c.amount - greatest(0, least(c.amount, coalesce(p.total_paid,0) - (c.cum_end - c.amount))) as remaining_amount
from cum c left join paid p on p.contract_id = c.contract_id;

create view v_contract_summary with (security_invoker = true) as
select fc.id as contract_id, fc.user_id, fc.case_id, fc.client_id, fc.contract_date, fc.total_fee,
  coalesce(p.total_paid,0) as total_paid,
  fc.total_fee - coalesce(p.total_paid,0) as remaining,
  coalesce(s.inst_paid,0) as installments_paid,
  coalesce(s.inst_remaining,0) as installments_remaining,
  coalesce(s.due_now,0) as installments_due,
  coalesce(s.overdue,0) as installments_overdue
from fee_contracts fc
left join (select contract_id, sum(amount) total_paid from payments where deleted_at is null group by contract_id) p
  on p.contract_id = fc.id
left join (
  select contract_id,
    sum(paid_amount) inst_paid,
    sum(remaining_amount) inst_remaining,
    sum(remaining_amount) filter (where due_date <= current_date) due_now,
    sum(remaining_amount) filter (where due_date <  current_date) overdue
  from v_installment_status group by contract_id
) s on s.contract_id = fc.id;

-- بدهی هر موکل، مجموع قراردادهای او
create view v_client_debt with (security_invoker = true) as
select client_id, user_id, sum(total_fee) total_fee, sum(total_paid) total_paid, sum(remaining) remaining
from v_contract_summary group by client_id, user_id;

-- Row Level Security: هر کاربر فقط داده خودش
do $$
declare t text;
begin
  foreach t in array array['clients','cases','fee_contracts','installments','payments','payment_history','collection_calls']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own_rows" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

create index on cases (client_id);
create index on fee_contracts (case_id);
create index on installments (contract_id, due_date);
create index on payments (contract_id) where deleted_at is null;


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
