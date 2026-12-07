-- Last updated: 2026-12-07 14:10 — Live Chat kit: the one Supabase table (only needed when saving in Supabase instead of files).
-- Run once: Supabase → SQL Editor → New query → paste this → Run.

create table if not exists public.livechat_records (
  kind text not null,            -- e.g. settings, chat, booking, lead, usage, knowledge, secret
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);

create index if not exists livechat_records_kind_updated on public.livechat_records (kind, updated_at desc);

-- Only the server (service role key) reads and writes this table; the public anon key gets nothing.
alter table public.livechat_records enable row level security;
