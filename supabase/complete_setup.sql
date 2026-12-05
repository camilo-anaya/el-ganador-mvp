-- ============================================================================
-- EL GANADOR - ESQUEMA MAESTRO DE PRODUCCIÓN PARA SUPABASE (POSTGRESQL)
-- Ejecuta este script en el SQL Editor de tu proyecto en Supabase (EL GANADOR)
-- ============================================================================

-- Habilitar extensión UUID
create extension if not exists "uuid-ossp";

-- 1. TABLA: SORTEOS / RIFAS (DRAWS)
create table if not exists public.draws (
  id text primary key,
  title text not null,
  admin text not null,
  category text not null,
  unit_price integer not null check (unit_price > 0),
  total_tickets integer not null check (total_tickets > 0),
  followers integer not null default 0,
  live integer not null default 0,
  emoji text not null,
  description text not null default '',
  business_city text not null default 'Colombia',
  territory_scope text not null default 'unspecified',
  territory_department text not null default '',
  territory_municipality text not null default '',
  territory_municipalities text not null default '',
  territory_departments text not null default '',
  business_description text not null default '',
  business_followers integer not null default 0,
  category_details text not null default '{}',
  owner_id text,
  product_value integer not null default 0,
  image_url text not null default '',
  published integer not null default 1,
  start_mode text not null default 'date',
  start_threshold integer not null default 100,
  scheduled_at timestamp with time zone,
  started_at timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  published_at timestamp with time zone
);

create index if not exists idx_draws_published on public.draws(published, live);
create index if not exists idx_draws_category on public.draws(category);

-- 2. TABLA: CUENTAS DE COMERCIOS Y USUARIOS
create table if not exists public.business_accounts (
  id text primary key,
  role text not null check (role in ('business', 'customer')),
  display_name text not null,
  email text not null unique,
  password_salt text not null,
  password_hash text not null,
  business_name text not null default '',
  business_city text not null default '',
  business_description text not null default '',
  category text not null default '',
  plan text not null default 'inicio',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  entity_type text not null default '',
  legal_name text not null default '',
  tax_id text not null default '',
  identity_number text not null default '',
  business_phone text not null default '',
  business_address text not null default '',
  business_photo_url text not null default '',
  business_banner_url text not null default '',
  bank_name text not null default '',
  bank_account_type text not null default 'Ahorros',
  bank_account_number text not null default '',
  bank_account_holder text not null default '',
  bank_account_doc text not null default '',
  account_status text not null default 'active',
  plan_expires_at timestamp with time zone
);

create index if not exists idx_accounts_email on public.business_accounts(email);
create index if not exists idx_accounts_plan on public.business_accounts(plan, account_status);

-- 3. TABLA: SESIONES
create table if not exists public.business_sessions (
  token_hash text primary key,
  account_id text not null references public.business_accounts(id) on delete cascade,
  expires_at timestamp with time zone not null
);

create index if not exists idx_sessions_account on public.business_sessions(account_id);
create index if not exists idx_sessions_expires on public.business_sessions(expires_at);

-- 4. TABLA: PARTICIPACIONES (RESERVAS Y COMPRAS)
create table if not exists public.participations (
  id text primary key,
  draw_id text not null references public.draws(id) on delete cascade,
  buyer_name text not null,
  buyer_email text not null,
  ticket_count integer not null,
  ticket_numbers text not null,
  total_amount integer not null,
  status text not null check (status in ('reserved', 'expired', 'sold', 'paid')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  expires_at timestamp with time zone not null,
  buyer_account_id text,
  receipt_hash text,
  wompi_transaction_id text,
  approved_at timestamp with time zone
);

alter table public.participations add column if not exists buyer_account_id text;
alter table public.participations add column if not exists receipt_hash text;
alter table public.participations add column if not exists wompi_transaction_id text;
alter table public.participations add column if not exists approved_at timestamp with time zone;

create index if not exists idx_participations_draw on public.participations(draw_id);
create index if not exists idx_participations_buyer on public.participations(buyer_email, status);

-- 5. TABLA: TIQUETES Y BALOTAS
create table if not exists public.tickets (
  draw_id text not null references public.draws(id) on delete cascade,
  number integer not null,
  status text not null check (status in ('available', 'reserved', 'sold')),
  participation_id text references public.participations(id) on delete set null,
  hold_until timestamp with time zone,
  primary key (draw_id, number)
);

create index if not exists idx_tickets_draw_status on public.tickets(draw_id, status, number);
create index if not exists idx_tickets_participation on public.tickets(participation_id);

-- 6. TABLA: PAGOS DE PLANES (WOMPI)
create table if not exists public.plan_payments (
  id text primary key,
  account_id text not null references public.business_accounts(id) on delete cascade,
  plan_id text not null,
  reference text not null unique,
  wompi_transaction_id text unique,
  amount_in_cents integer not null,
  currency text not null default 'COP',
  status text not null default 'PENDING',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_plan_payments_reference on public.plan_payments(reference);
create index if not exists idx_plan_payments_account on public.plan_payments(account_id);

-- 7. TABLA: HISTORIAL DE EVENTOS DE PAGO
create table if not exists public.payment_events (
  id text primary key,
  account_id text not null,
  event_type text not null,
  description text not null,
  amount integer not null default 0,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_payment_events_account on public.payment_events(account_id, created_at desc);

-- 8. TABLA: CERTIFICADOS CRIPTOGRÁFICOS DE SORTEO (SHA-256)
create table if not exists public.public_certificates (
  draw_id text primary key,
  payload_json text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 9. TABLA: HISTORIAS (STORIES 24H)
create table if not exists public.business_stories (
  id text primary key,
  account_id text not null references public.business_accounts(id) on delete cascade,
  media_url text not null,
  media_type text not null default 'image',
  caption text not null default '',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  expires_at timestamp with time zone not null,
  views_count integer not null default 0
);

create index if not exists idx_stories_expiry on public.business_stories(account_id, expires_at);

-- 10. TABLA: NOVEDADES Y NOTICIAS
create table if not exists public.business_news (
  id text primary key,
  account_id text not null references public.business_accounts(id) on delete cascade,
  content text not null,
  image_url text not null default '',
  images_json text not null default '[]',
  ticket_price integer default 25000,
  ticket_count integer default 100,
  mechanic text default 'balotera',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_news_created on public.business_news(account_id, created_at desc);

-- 11. BUCKET DE SUPABASE STORAGE PARA MULTIMEDIA
insert into storage.buckets (id, name, public)
values ('elganador-storage', 'elganador-storage', true)
on conflict (id) do update set public = true;

-- Políticas de Acceso Público para Storage
drop policy if exists "Archivos públicos en elganador-storage" on storage.objects;
create policy "Archivos públicos en elganador-storage"
on storage.objects for select
using (bucket_id = 'elganador-storage');

drop policy if exists "Carga permitida en elganador-storage" on storage.objects;
create policy "Carga permitida en elganador-storage"
on storage.objects for insert
with check (bucket_id = 'elganador-storage');

-- 12. HISTORIAS PÚBLICAS MULTIUSUARIO (24 HORAS + ESTILOS INSTAGRAM)
create table if not exists public.public_stories (
  id text primary key,
  merchant text not null default 'Tu Historia',
  short_name text not null default 'Tú',
  icon text not null default '✨',
  avatar text not null default '',
  story_image text not null,
  media_type text not null default 'image',
  video_url text,
  headline text not null default '',
  caption text not null default '',
  badge_text text not null default '',
  cta_text text not null default 'Ver Sorteos Activos →',
  style_json text not null default '{}',
  created_at_ms bigint not null,
  expires_at_ms bigint not null
);

-- 13. CHAT OFICIAL DE ENTREGA DE PREMIOS
create table if not exists public.prize_chat_messages (
  id text primary key,
  room_id text not null,
  sender_role text not null,
  sender_name text not null,
  message text not null,
  created_at text not null
);
create index if not exists prize_chat_room_created_idx
  on public.prize_chat_messages(room_id, created_at asc);

-- 14. CONTROL DE OPERADOR SOLVIO (APROBACIÓN RIFAS, CIERRE CONGELADO, ACTAS INMUTABLES Y KYB)
create table if not exists public.operator_draw_reviews (
  draw_id text primary key,
  review_status text not null default 'pending_review',
  sales_closed integer not null default 0,
  sales_closed_at text,
  eligible_count integer not null default 0,
  eligible_tickets_json text,
  eligible_hash text,
  winner_ticket text,
  winner_name text,
  winner_email text,
  winner_seed_hash text,
  acta_hash text,
  drawn_at text,
  operator_notes text not null default '',
  reviewed_by text not null default '',
  updated_at text not null
);

create table if not exists public.operator_merchant_reviews (
  account_id text primary key,
  kyb_status text not null default 'pending',
  notes text not null default '',
  reviewed_by text not null default '',
  updated_at text not null
);

create table if not exists public.operator_audit_log (
  id text primary key,
  actor text not null,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  details_json text not null,
  entry_hash text not null,
  created_at text not null
);

-- 15. CORREOS TRANSACCIONALES (RESEND) Y RECUPERACIÓN DE CONTRASEÑA
create table if not exists public.email_logs (
  id text primary key,
  recipient text not null,
  subject text not null,
  template text not null,
  status text not null,
  provider_id text,
  error_detail text,
  created_at text not null
);

create table if not exists public.password_reset_tokens (
  token_hash text primary key,
  account_id text not null,
  email text not null,
  code_hash text not null,
  expires_at text not null,
  used_at text,
  created_at text not null
);

-- 15B. BLINDAJE ANTIFRAUDE Y EVIDENCIA PROBATORIA ANTI-CONTRACARGO
create table if not exists public.payment_fraud_evidence (
  id text primary key,
  reference text not null,
  draw_id text not null,
  buyer_name text not null,
  buyer_email text not null,
  buyer_phone text not null default '',
  buyer_doc_type text not null default 'CC',
  buyer_doc_number text not null default '',
  client_ip text not null default 'unknown',
  user_agent text not null default '',
  country_hint text not null default '',
  amount_cop integer not null default 0,
  ticket_count integer not null default 1,
  terms_accepted integer not null default 1,
  risk_score integer not null default 0,
  risk_flags_json text not null default '[]',
  evidence_hash text not null,
  status text not null default 'pending',
  created_at text not null
);
create index if not exists payment_fraud_evidence_ref_idx
  on public.payment_fraud_evidence(reference);
create index if not exists payment_fraud_evidence_ip_created_idx
  on public.payment_fraud_evidence(client_ip, created_at);

create table if not exists public.payment_fraud_strikes (
  id text primary key,
  subject_key text not null,
  reason text not null,
  reference text not null default '',
  created_at text not null
);
create index if not exists payment_fraud_strikes_subject_idx
  on public.payment_fraud_strikes(subject_key, created_at);

-- 15C. RIFAS DEMO EN VIVO MULTI-DISPOSITIVO (CARTÓN 1-100 + SORTEO EN VIVO SHA-256)
create table if not exists public.demo_live_raffles (
  id text primary key,
  title text not null,
  description text not null default '',
  merchant text not null default 'Comercio Aliado',
  city text not null default 'Colombia',
  ticket_price integer not null default 5000,
  total_tickets integer not null default 100,
  image_url text not null default '/galeria-premios-el-ganador-realista.jpg',
  status text not null default 'open',
  winner_number integer,
  winner_name text,
  winner_phone text,
  eligible_hash text,
  acta_hash text,
  drawn_at text,
  created_at text not null
);

create table if not exists public.demo_live_tickets (
  id text primary key,
  raffle_id text not null,
  ticket_number text not null,
  buyer_name text not null,
  buyer_phone text not null default '',
  ticket_hash text not null,
  created_at text not null,
  unique (raffle_id, ticket_number)
);
create index if not exists demo_live_tickets_raffle_idx
  on public.demo_live_tickets(raffle_id, ticket_number);

-- 16. BUCKETS ADICIONALES DE SUPABASE STORAGE (PREMIOS E HISTORIAS)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true), ('stories', 'stories', true)
on conflict (id) do update set public = true;

-- 17. BLINDAJE DE SEGURIDAD RLS (ROW LEVEL SECURITY) EN TODAS LAS TABLAS
-- Impide que clientes con la llave pública anon lean o modifiquen boletas, pagos,
-- sesiones, cuentas o auditoría directamente por REST. Todo acceso pasa por las APIs
-- server-side de Next.js (DATABASE_URL / service_role).
alter table public.draws enable row level security;
alter table public.business_accounts enable row level security;
alter table public.business_sessions enable row level security;
alter table public.participations enable row level security;
alter table public.tickets enable row level security;
alter table public.plan_payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.public_certificates enable row level security;
alter table public.business_stories enable row level security;
alter table public.business_news enable row level security;
alter table public.public_stories enable row level security;
alter table public.prize_chat_messages enable row level security;
alter table public.operator_draw_reviews enable row level security;
alter table public.operator_merchant_reviews enable row level security;
alter table public.operator_audit_log enable row level security;
alter table public.email_logs enable row level security;
alter table public.password_reset_tokens enable row level security;
alter table public.payment_fraud_evidence enable row level security;
alter table public.payment_fraud_strikes enable row level security;
alter table public.demo_live_raffles enable row level security;
alter table public.demo_live_tickets enable row level security;

revoke all on table
  public.business_accounts,
  public.business_sessions,
  public.participations,
  public.tickets,
  public.plan_payments,
  public.payment_events,
  public.prize_chat_messages,
  public.operator_draw_reviews,
  public.operator_merchant_reviews,
  public.operator_audit_log,
  public.email_logs,
  public.password_reset_tokens,
  public.payment_fraud_evidence,
  public.payment_fraud_strikes,
  public.demo_live_raffles,
  public.demo_live_tickets
from anon, authenticated;

-- Lectura pública estrictamente limitada a catálogos/certificados públicos (solo SELECT)
drop policy if exists "public_read_published_draws" on public.draws;
create policy "public_read_published_draws"
  on public.draws for select to anon, authenticated
  using (published = 1);

drop policy if exists "public_read_certificates" on public.public_certificates;
create policy "public_read_certificates"
  on public.public_certificates for select to anon, authenticated
  using (true);

drop policy if exists "public_read_stories" on public.public_stories;
create policy "public_read_stories"
  on public.public_stories for select to anon, authenticated
  using (true);

-- ============================================================================
-- FIN DEL ESQUEMA MAESTRO
-- ============================================================================
