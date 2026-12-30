-- Diamond Manager — Supabase cloud sync schema
-- Supabase dashboard > SQL Editor mein poora paste kar ke Run karo.
--
-- Design: poora record (purchases/customers/sales/payments/expenses/settings/
-- audit) ek hi jsonb mein, har user ki ek row. App ka local DB shape wesay hi
-- sync hota hai. PIN cloud par kabhi nahi jata (app bhejne se pehle hata deti hai).
-- RLS ki wajah se har user sirf apna record parh/likh sakta hai.

create table if not exists public.app_state (
  owner uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

drop policy if exists "owner only" on public.app_state;
create policy "owner only" on public.app_state
  for all
  using (auth.uid() = owner)
  with check (auth.uid() = owner);
