-- Diamond Manager — Supabase schema (future sync ke liye)
-- Supabase dashboard > SQL Editor mein paste kar ke run karo.
-- Phir app mein VITE_SUPABASE_URL aur VITE_SUPABASE_ANON_KEY set karo (.env.example dekho).

create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users(id) default auth.uid(),
  date date not null, diamonds bigint not null, cost_pkr numeric not null,
  note text, created_at timestamptz default now()
);
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users(id) default auth.uid(),
  name text not null, chamet_id text, phone text, created_at timestamptz default now()
);
create table if not exists sales (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users(id) default auth.uid(),
  customer_id uuid references customers(id),
  date date not null, diamonds bigint not null, rate_per_lakh numeric not null,
  amount_pkr numeric not null, paid_pkr numeric not null default 0,
  fifo_cost numeric not null default 0, allocations jsonb not null default '[]',
  created_at timestamptz default now()
);
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users(id) default auth.uid(),
  customer_id uuid references customers(id),
  amount_pkr numeric not null, date date not null, allocations jsonb not null default '[]',
  created_at timestamptz default now()
);
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users(id) default auth.uid(),
  date date not null, amount_pkr numeric not null, note text, created_at timestamptz default now()
);
create table if not exists settings (
  owner uuid primary key references auth.users(id) default auth.uid(),
  default_rate_per_lakh numeric not null default 5000
);

alter table purchases enable row level security;
alter table customers enable row level security;
alter table sales enable row level security;
alter table payments enable row level security;
alter table expenses enable row level security;
alter table settings enable row level security;

create policy "owner only" on purchases for all using (auth.uid() = owner) with check (auth.uid() = owner);
create policy "owner only" on customers for all using (auth.uid() = owner) with check (auth.uid() = owner);
create policy "owner only" on sales for all using (auth.uid() = owner) with check (auth.uid() = owner);
create policy "owner only" on payments for all using (auth.uid() = owner) with check (auth.uid() = owner);
create policy "owner only" on expenses for all using (auth.uid() = owner) with check (auth.uid() = owner);
create policy "owner only" on settings for all using (auth.uid() = owner) with check (auth.uid() = owner);
