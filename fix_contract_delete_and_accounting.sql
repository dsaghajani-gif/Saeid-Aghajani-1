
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
