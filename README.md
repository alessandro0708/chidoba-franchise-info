# chidoba Franchise-Info

Web-App, mit der die chidoba-Zentrale Meldungen (Infos, Aktionen, Feiertage, Dringendes) an die Franchisepartner schickt. Partner bestätigen „Gelesen“ und melden Öffnungszeiten zurück.

- Reine HTML/JavaScript-Seite ohne Build-Schritt (läuft auf Cloudflare Pages).
- Daten und Anmeldung (E-Mail-Link) über Supabase. Zugriffsregeln in `supabase/setup.sql`.
- Zugang nur für E-Mail-Adressen in der Tabelle `standorte`.

Einrichtung: siehe [ANLEITUNG.md](ANLEITUNG.md).
