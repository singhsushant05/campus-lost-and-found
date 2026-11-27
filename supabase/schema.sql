-- Campus Lost and Found Management System
-- Run this SQL in your Supabase Dashboard -> SQL Editor

-- 1. Users table
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  phone text default '',
  roll_no text default '',
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- 2. Items table
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  type text not null check (type in ('lost', 'found')),
  category text not null default 'Other',
  description text not null,
  location text not null,
  item_date date not null,
  status text not null default 'open' check (status in ('open', 'recovered', 'closed')),
  contact_info text default '',
  image_url text default '',
  image_path text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_items_type on public.items(type);
create index if not exists idx_items_status on public.items(status);
create index if not exists idx_items_category on public.items(category);
create index if not exists idx_items_created_at on public.items(created_at desc);

-- 3. Cloud Object Storage bucket for item images
insert into storage.buckets (id, name, public)
values ('item-images', 'item-images', true)
on conflict (id) do nothing;

