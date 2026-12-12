-- chidoba Franchise-Info: Datenbank einrichten
-- Diesen ganzen Text einmal im Supabase "SQL Editor" einfügen und auf "Run" klicken.
-- Ganz unten DEINE E-Mail-Adresse eintragen, damit du Zugang zur Zentrale bekommst.

-- 1) Tabellen ---------------------------------------------------------------

-- Wer darf rein? Jeder Standort (Partner) und jede Person der Zentrale steht hier mit E-Mail.
create table if not exists public.standorte (
  id uuid primary key default gen_random_uuid(),
  name text not null,                 -- z. B. "chidoba Frankfurt Zeil"
  ansprechpartner text,               -- z. B. "Maria Muster"
  email text not null unique,         -- mit dieser Adresse meldet sich die Person an
  rolle text not null default 'partner' check (rolle in ('partner','zentrale')),
  created_at timestamptz not null default now()
);

-- Meldungen der Zentrale
create table if not exists public.meldungen (
  id uuid primary key default gen_random_uuid(),
  typ text not null check (typ in ('info','aktion','feiertag','dringend')),
  titel text not null check (char_length(titel) between 1 and 120),
  text text check (char_length(text) <= 2000),
  link_text text,
  link_url text check (link_url is null or link_url ~* '^https://'),
  rueckmeldung boolean not null default false,  -- Öffnungszeiten abfragen?
  erstellt_von text,
  created_at timestamptz not null default now()
);

-- Wer hat welche Meldung gelesen?
create table if not exists public.gelesen (
  meldung_id uuid not null references public.meldungen(id) on delete cascade,
  email text not null,
  gelesen_am timestamptz not null default now(),
  primary key (meldung_id, email)
);

-- Rückmeldungen zu Öffnungszeiten
create table if not exists public.rueckmeldungen (
  meldung_id uuid not null references public.meldungen(id) on delete cascade,
  email text not null,
  status text not null check (status in ('Geöffnet','Verkürzt','Geschlossen')),
  zeiten text check (char_length(zeiten) <= 100),
  gemeldet_am timestamptz not null default now(),
  primary key (meldung_id, email)
);

-- 2) Hilfsfunktionen: Wer ist angemeldet? -------------------------------------

create or replace function public.meine_email() returns text
language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create or replace function public.ist_mitglied() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.standorte where lower(email) = public.meine_email())
$$;

create or replace function public.ist_zentrale() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.standorte
                 where lower(email) = public.meine_email() and rolle = 'zentrale')
$$;

-- 3) Zugriffsregeln (jeder sieht nur, was er sehen darf) ------------------------

alter table public.standorte      enable row level security;
alter table public.meldungen      enable row level security;
alter table public.gelesen        enable row level security;
alter table public.rueckmeldungen enable row level security;

-- Standorte: Zentrale sieht und pflegt alle, Partner sehen nur sich selbst.
drop policy if exists "standorte lesen" on public.standorte;
create policy "standorte lesen" on public.standorte for select to authenticated
  using (public.ist_zentrale() or lower(email) = public.meine_email());
drop policy if exists "standorte pflegen" on public.standorte;
create policy "standorte pflegen" on public.standorte for all to authenticated
  using (public.ist_zentrale()) with check (public.ist_zentrale());

-- Meldungen: alle Mitglieder lesen, nur Zentrale schreibt.
drop policy if exists "meldungen lesen" on public.meldungen;
create policy "meldungen lesen" on public.meldungen for select to authenticated
  using (public.ist_mitglied());
drop policy if exists "meldungen schreiben" on public.meldungen;
create policy "meldungen schreiben" on public.meldungen for all to authenticated
  using (public.ist_zentrale()) with check (public.ist_zentrale());

-- Gelesen: jeder trägt nur sich selbst ein; Zentrale sieht alles.
drop policy if exists "gelesen lesen" on public.gelesen;
create policy "gelesen lesen" on public.gelesen for select to authenticated
  using (public.ist_zentrale() or lower(email) = public.meine_email());
drop policy if exists "gelesen eintragen" on public.gelesen;
create policy "gelesen eintragen" on public.gelesen for insert to authenticated
  with check (public.ist_mitglied() and lower(email) = public.meine_email());

-- Rückmeldungen: jeder meldet nur für sich; Zentrale sieht alles.
drop policy if exists "rueck lesen" on public.rueckmeldungen;
create policy "rueck lesen" on public.rueckmeldungen for select to authenticated
  using (public.ist_zentrale() or lower(email) = public.meine_email());
drop policy if exists "rueck eintragen" on public.rueckmeldungen;
create policy "rueck eintragen" on public.rueckmeldungen for insert to authenticated
  with check (public.ist_mitglied() and lower(email) = public.meine_email());
drop policy if exists "rueck aendern" on public.rueckmeldungen;
create policy "rueck aendern" on public.rueckmeldungen for update to authenticated
  using (lower(email) = public.meine_email())
  with check (public.ist_mitglied() and lower(email) = public.meine_email());

-- 4) Dich selbst als Zentrale eintragen -----------------------------------------
-- Ersetze die Beispiel-Adresse durch DEINE E-Mail-Adresse und entferne die zwei Striche "--" am Zeilenanfang:
-- insert into public.standorte (name, ansprechpartner, email, rolle)
-- values ('Zentrale', 'Alessandro', 'deine-email@beispiel.de', 'zentrale')
-- on conflict (email) do update set rolle = 'zentrale';
