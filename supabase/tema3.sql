-- Tema 3: etapa „Achitat”, sursa „Voce”, istoricul știe cine a mutat fișa (Panou / MCP / Factură), facturi.
-- Se lipește o singură dată în Supabase → SQL Editor → Run (după schema.sql și tema2.sql).
-- Se poate rula și de mai multe ori: nu strică nimic.

-- ---------- 1. Etape și surse noi ----------
alter table public.clienti drop constraint if exists clienti_sursa_check;
alter table public.clienti add constraint clienti_sursa_check check (sursa in ('Site', 'Manual', 'Telegram', 'Voce'));

alter table public.clienti drop constraint if exists clienti_etapa_check;
alter table public.clienti add constraint clienti_etapa_check
  check (etapa in ('noua', 'contactat', 'confirmata', 'achitat', 'cazat', 'refuz'));

-- Cine a făcut mutarea: din panou, prin MCP (Claude Code), la plata facturii sau de la agentul vocal.
alter table public.istoric_etape add column if not exists sursa text not null default 'Panou';

-- ---------- 2. Facturi ----------
create table if not exists public.facturi (
  id             bigint generated always as identity primary key,  -- numărul facturii, crește singur, fără repetări
  created_at     timestamptz not null default now(),
  client_id      bigint not null references public.clienti (id) on delete restrict,
  motiv          text not null default 'buton' check (motiv in ('buton', 'auto')),
  data           date not null,
  scadenta       date not null,
  client_nume    text not null,
  client_telefon text not null default '',
  pozitii        jsonb not null,
  total          numeric(12, 2) not null check (total >= 0),
  moneda         text not null default 'MDL',
  status         text not null default 'neachitata' check (status in ('neachitata', 'achitata')),
  achitata_la    timestamptz,
  fisier_cale    text,
  trimisa_la     timestamptz,
  trimisa_catre  text
);
create index if not exists facturi_client on public.facturi (client_id, id desc);
-- Factura automată se face o singură dată pe fișă, chiar dacă fișa revine pe aceeași etapă.
create unique index if not exists facturi_auto_o_data on public.facturi (client_id) where motiv = 'auto';

alter table public.facturi enable row level security;
revoke all on public.facturi from anon, authenticated;

insert into storage.buckets (id, name, public)
values ('facturi', 'facturi', false)
on conflict (id) do nothing;

-- ---------- 3. Datele sejurului direct în fișă (pentru factură) ----------
alter table public.clienti add column if not exists sosire date;
alter table public.clienti add column if not exists plecare date;
alter table public.clienti add column if not exists oaspeti smallint;
update public.clienti k set sosire = c.sosire, plecare = c.plecare, oaspeti = c.oaspeti
from public.cereri c where k.cerere_id = c.id and k.sosire is null;
