-- Verbatim 1.0: tables, grants, policies and indexes.
--
-- This project has "Enable RLS on new tables automatically" ON and "Grant API access to
-- new tables automatically" OFF. This file works either way: it enables RLS itself, and it
-- states every grant explicitly. Each table first revokes everything from the API roles,
-- then grants only what a policy backs.
--
-- Rule of thumb used throughout:
--   * what the user OWNS and may edit (display name, checklists, review titles) can be
--     written by the user, row by row, through RLS;
--   * what the PIPELINE produces (documents, answers, usage, share tokens) can be read and
--     deleted by its owner but only WRITTEN by server code (service_role). That keeps a
--     user from forging a "verified" answer that someone else would then see on a shared
--     page, and from bypassing quotas.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 100),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated, service_role;
grant select on table public.profiles to authenticated;
-- Column-level: a user can change their display name and nothing else, so is_admin can only
-- be set by the database owner.
grant update (display_name) on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;
create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- checklists (the user's saved checklists)
-- ---------------------------------------------------------------------------
create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 300),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 25),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checklists_user_idx on public.checklists (user_id, updated_at desc);
alter table public.checklists enable row level security;
revoke all on table public.checklists from anon, authenticated, service_role;
grant select, insert, update, delete on table public.checklists to authenticated, service_role;
create policy checklists_select_own on public.checklists for select to authenticated using (user_id = (select auth.uid()));
create policy checklists_insert_own on public.checklists for insert to authenticated with check (user_id = (select auth.uid()));
create policy checklists_update_own on public.checklists for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy checklists_delete_own on public.checklists for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- reviews (one review session)
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  checklist jsonb not null check (jsonb_typeof(checklist) = 'object'), -- a snapshot, so editing a saved checklist never changes an old review
  status text not null default 'running' check (status in ('running', 'done', 'partial', 'error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_user_idx on public.reviews (user_id, created_at desc);
alter table public.reviews enable row level security;
revoke all on table public.reviews from anon, authenticated, service_role;
grant select, delete on table public.reviews to authenticated;
grant update (title) on table public.reviews to authenticated; -- rename
grant select, insert, update, delete on table public.reviews to service_role;
create policy reviews_select_own on public.reviews for select to authenticated using (user_id = (select auth.uid()));
create policy reviews_update_own on public.reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy reviews_delete_own on public.reviews for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- documents (one per uploaded PDF in a review)
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  storage_path text, -- {user_id}/{review_id}/{document_id}.pdf, null once the file is gone
  page_count integer not null check (page_count >= 0),
  size_bytes bigint not null check (size_bytes >= 0),
  pages jsonb not null default '[]'::jsonb, -- extracted page text, so reopening needs no re-extraction
  status text not null default 'done' check (status in ('done', 'error')),
  error text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index documents_review_idx on public.documents (review_id);
create index documents_user_idx on public.documents (user_id);
create index documents_expires_idx on public.documents (expires_at);
alter table public.documents enable row level security;
revoke all on table public.documents from anon, authenticated, service_role;
grant select, delete on table public.documents to authenticated;
grant select, insert, update, delete on table public.documents to service_role;
create policy documents_select_own on public.documents for select to authenticated using (user_id = (select auth.uid()));
create policy documents_delete_own on public.documents for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- answers (verified results per document and question)
-- ---------------------------------------------------------------------------
create table public.answers (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 100),
  status text not null check (status in ('found', 'not_found', 'unsupported')),
  quotes jsonb not null default '[]'::jsonb,
  dropped_quotes jsonb not null default '[]'::jsonb,
  explanation text not null default '',
  readout jsonb not null default '[]'::jsonb, -- one readout per verified quote, computed by the server
  created_at timestamptz not null default now(),
  unique (document_id, item_id)
);
create index answers_user_idx on public.answers (user_id);
alter table public.answers enable row level security;
revoke all on table public.answers from anon, authenticated, service_role;
grant select, delete on table public.answers to authenticated;
grant select, insert, update, delete on table public.answers to service_role;
create policy answers_select_own on public.answers for select to authenticated using (user_id = (select auth.uid()));
create policy answers_delete_own on public.answers for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- usage (one row per model call; the source for quotas and for the owner's numbers)
-- ---------------------------------------------------------------------------
create table public.usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null, -- null for a signed-out sample run, or after the account is deleted
  document_id uuid references public.documents (id) on delete set null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(12, 6),
  latency_ms integer not null default 0,
  state text not null default 'reserved' check (state in ('reserved', 'done', 'failed')),
  day date not null default ((now() at time zone 'utc')::date),
  created_at timestamptz not null default now()
);
create index usage_user_day_idx on public.usage (user_id, day);
create index usage_day_idx on public.usage (day);
alter table public.usage enable row level security;
revoke all on table public.usage from anon, authenticated, service_role;
grant select on table public.usage to authenticated;
grant select, insert, update, delete on table public.usage to service_role;
create policy usage_select_own on public.usage for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- share_links
-- ---------------------------------------------------------------------------
create table public.share_links (
  token text primary key check (char_length(token) between 32 and 64),
  review_id uuid not null references public.reviews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  include_pdf boolean not null default false,
  show_owner boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);
create index share_links_review_idx on public.share_links (review_id);
create index share_links_user_idx on public.share_links (user_id);
alter table public.share_links enable row level security;
revoke all on table public.share_links from anon, authenticated, service_role;
grant select, delete on table public.share_links to authenticated;
grant update (revoked_at) on table public.share_links to authenticated; -- revoke
grant select, insert, update, delete on table public.share_links to service_role;
create policy share_links_select_own on public.share_links for select to authenticated using (user_id = (select auth.uid()));
create policy share_links_update_own on public.share_links for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy share_links_delete_own on public.share_links for delete to authenticated using (user_id = (select auth.uid()));
