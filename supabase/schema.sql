-- Supreme Talented Spiritual Home - Supabase PostgreSQL Schema & Storage Policies
-- Run this in your Supabase SQL Editor when connecting your production Supabase project.

create extension if not exists "pgcrypto";

create table if not exists public.categories (
  id text primary key,
  slug text unique not null,
  name text not null,
  name_yo text,
  description text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  name_yo text,
  subtitle text,
  subtitle_yo text,
  description text not null,
  description_yo text,
  price numeric(12, 2) not null check (price >= 0),
  cost_price numeric(12, 2) default 0 check (cost_price >= 0),
  category text not null,
  image_url text not null,
  indications text[] default '{}',
  usage_guide text,
  usage_guide_yo text,
  size_label text default '750ml',
  stock_count integer not null default 25 check (stock_count >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  featured boolean not null default false,
  trending boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.delivery_zones (
  id text primary key,
  name text not null,
  eta text not null,
  fee numeric(12, 2) not null check (fee >= 0),
  notes text,
  active boolean not null default true
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  tracking_code text unique not null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  delivery_zone_id text not null,
  delivery_zone_name text not null,
  delivery_address text not null,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(12, 2) not null,
  delivery_fee numeric(12, 2) not null,
  total numeric(12, 2) not null,
  payment_method text not null default 'whatsapp_confirm',
  status text not null default 'Pending' check (status in ('Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled')),
  waybill_number text,
  courier_name text,
  estimated_delivery_eta text,
  status_history jsonb not null default '[]'::jsonb,
  notes text,
  source text not null default 'web',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.consultations (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  customer_phone text not null,
  category text not null,
  preferred_window text not null,
  concern_summary text not null,
  status text not null default 'New' check (status in ('New', 'Reviewed', 'Scheduled', 'Completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  active boolean not null default true
);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text,
  media_type text not null default 'photo' check (media_type in ('photo', 'video')),
  media_url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  path text not null,
  product_id text,
  source text not null default 'web',
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id text primary key default 'default',
  business_name text not null,
  label_brand_name text not null,
  tagline text not null,
  contact_address text not null,
  contact_email text not null,
  contact_phone text not null,
  whatsapp_number text not null,
  secondary_phone text,
  business_hours text not null,
  sunday_hours text not null,
  google_place_id text,
  google_reviews_enabled boolean not null default false,
  android_min_version text not null default '1.0.0',
  announcement_text text,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_credentials (
  id text primary key default 'primary',
  email text not null,
  password_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  reviewer_name text not null,
  location text,
  rating integer not null check (rating >= 1 and rating <= 5),
  title text,
  comment text not null,
  verified_purchase boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_logs (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  product_name text not null,
  delta integer not null,
  previous_stock integer not null,
  new_stock integer not null,
  reason text not null,
  note text,
  actor_email text,
  created_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id text primary key,
  kind text not null check (kind in ('web', 'fcm')),
  tracking_code text,
  customer_phone text,
  endpoint text,
  keys jsonb,
  fcm_token text,
  platform text not null default 'web',
  created_at timestamptz not null default now()
);

create index if not exists idx_product_reviews_product_id on public.product_reviews (product_id);
create index if not exists idx_inventory_logs_product_id on public.inventory_logs (product_id);
create index if not exists idx_orders_tracking_code on public.orders (tracking_code);

create table if not exists public.ai_providers (
  id text primary key,
  name text not null,
  provider_type text not null default 'openai_compatible' check (provider_type in ('openai_compatible', 'gemini')),
  base_url text not null default '',
  model text not null,
  models jsonb not null default '[]'::jsonb,
  api_key text not null default '',
  priority integer not null default 1,
  active boolean not null default true,
  timeout_ms integer not null default 8000,
  last_status text default 'untested',
  last_latency_ms integer,
  last_error text,
  last_tested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_providers_priority on public.ai_providers (priority asc);

create table if not exists public.app_updates (
  id text primary key default 'default',
  github_repo text not null default 'alexa-like/Supreme-project-',
  auto_sync_github boolean not null default true,
  customer_release jsonb not null default '{}'::jsonb,
  admin_release jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Storage bucket for product and gallery uploads (public read, service-role write)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

-- Enable Row Level Security (server-side service role bypasses RLS; anon reads public storefront tables)
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.faqs enable row level security;
alter table public.gallery_items enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.consultations enable row level security;
alter table public.analytics_events enable row level security;
alter table public.admin_credentials enable row level security;
alter table public.product_reviews enable row level security;
alter table public.inventory_logs enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.ai_providers enable row level security;
revoke all on table public.ai_providers from anon, authenticated;
grant select, insert, update, delete on table public.ai_providers to service_role;
alter table public.app_updates enable row level security;

create policy "Public read active categories" on public.categories for select using (active = true);
create policy "Public read active products" on public.products for select using (active = true);
create policy "Public read active delivery zones" on public.delivery_zones for select using (active = true);
create policy "Public read active faqs" on public.faqs for select using (active = true);
create policy "Public read gallery" on public.gallery_items for select using (true);
create policy "Public read store settings" on public.store_settings for select using (true);
create policy "Public read product reviews" on public.product_reviews for select using (true);
