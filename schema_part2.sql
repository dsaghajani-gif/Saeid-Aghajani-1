-- اجرا پس از schema.sql
create table tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, date date not null default current_date,
  start_time time, end_time time, priority int not null default 3 check (priority between 1 and 3),
  done boolean not null default false, notes text, created_at timestamptz not null default now());
create table routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, time time, created_at timestamptz not null default now());
create table routine_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  routine_id uuid not null references routines on delete cascade, day date not null,
  unique (routine_id, day));
do $$ declare t text; begin
  foreach t in array array['tasks','routines','routine_logs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own_rows" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop; end $$;
create index on tasks (user_id, date);
