# chidoba Franchise-Info: Einrichtung

Diese Anleitung bringt die App in 3 Schritten online. Du brauchst etwa 20 Minuten.

## Schritt 1: Datenbank bei Supabase anlegen

1. Öffne https://supabase.com/dashboard und melde dich an.
2. Klicke auf **New project**.
   - Name: `chidoba-franchise-info`
   - Database Password: auf **Generate a password** klicken und das Passwort sicher aufbewahren (z. B. im Passwort-Manager). Du brauchst es im Alltag nicht.
   - Region: **Central EU (Frankfurt)**
   - Auf **Create new project** klicken und ca. 2 Minuten warten.
3. Links im Menü auf **SQL Editor** klicken, dann **New query**.
4. Den kompletten Inhalt der Datei `supabase/setup.sql` hineinkopieren.
5. Ganz unten bei Abschnitt 4: deine E-Mail-Adresse statt `deine-email@beispiel.de` eintragen und die zwei Striche `--` am Anfang der drei Zeilen entfernen.
6. Auf **Run** klicken. Es sollte „Success“ erscheinen.

## Schritt 2: Anmeldung einstellen

1. Links auf **Authentication** → **URL Configuration**.
2. Bei **Site URL** die Adresse der App eintragen (die bekommst du in Schritt 3, z. B. `https://chidoba-franchise-info.pages.dev`). Das kannst du nach Schritt 3 nachholen.
3. Links auf **Project Settings** → **API** (oder **Data API**). Dort stehen:
   - **Project URL** (sieht aus wie `https://abcd1234.supabase.co`)
   - **anon / publishable key** (langer Text)
   Diese zwei Werte gibst du Claude, damit sie in `config.js` eingetragen werden. Den **service_role / secret** Schlüssel bitte NIE weitergeben.

**Wichtig zu E-Mails:** Supabase verschickt die Anmelde-E-Mails im kostenlosen Tarif nur an Mitglieder deines Supabase-Teams und nur sehr wenige pro Stunde. Zum Testen mit deiner eigenen Adresse reicht das. Bevor die Partner sich anmelden, richten wir den E-Mail-Versand über Resend ein (kostenlos bis 3.000 E-Mails im Monat).

## Schritt 3: Webseite bei Cloudflare veröffentlichen

1. Öffne https://dash.cloudflare.com und lege ein kostenloses Konto an (oder melde dich an).
2. Links **Workers & Pages** → **Create** → Reiter **Pages** → **Connect to Git**.
3. GitHub verbinden und das Projekt `chidoba-franchise-info` auswählen.
4. Einstellungen:
   - Framework preset: **None**
   - Build command: leer lassen
   - Build output directory: `/`
5. **Save and Deploy**. Nach ca. 1 Minute bekommst du eine Adresse wie `https://chidoba-franchise-info.pages.dev`.
6. Diese Adresse in Supabase bei **Site URL** eintragen (Schritt 2).

Ab jetzt wird jede Änderung im GitHub-Projekt automatisch online gestellt.

## Alltag

- **Partner hinzufügen:** In der App als Zentrale anmelden → Reiter **Standorte** → Name, Ansprechpartner, E-Mail eintragen.
- **Meldung schreiben:** Reiter **Zentrale** → Formular ausfüllen → **Senden**.
- **Wer hat gelesen / geantwortet:** Reiter **Zentrale**, unter jeder Meldung aufklappen.
