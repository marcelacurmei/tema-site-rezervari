# Arhitectura: Airport Boutique Residence

Site static (`public/`) + funcții Vercel (`api/`) pe Node 20+, date în Supabase. Fără build, fără framework.

## Fluxuri principale
- **Cerere de pe site:** `public/index.html` + `app.js` → `POST api/cerere.js` → `lib/supabase.js` (tabela `cereri`) + `lib/crm.js` (fișă, sursa „Site”) + `lib/telegram.js` (anunț).
- **Panoul `/admin`:** `public/admin*.js` → `api/admin/*` (login prin Supabase Auth, apoi token). Module: cereri, crm, cheltuieli (bonuri citite cu `lib/claude.js`), facturi (`lib/facturi.js` + PDF în `lib/factura-pdf.js`, fonturi în `lib/fonturi/`), imagini (`lib/gemini.js`), telegram.
- **Telegram Mini App `/mini`:** `public/mini*` → `api/mini.js`, verificare `initData` în `lib/telegram-mini.js`.
- **Asistent vocal:** `public/voce.js` (ElevenLabs) → `POST api/voce.js` (antet secret) → fișă CRM cu sursa „Voce”.
- **Server MCP al CRM-ului:** `api/mcp.js` (token `MCP_TOKEN`) → uneltele din `lib/mcp-crm.js`.

## Fișiere-nod (atinse de multe fluxuri)
- `lib/supabase.js`: REST, autentificare, Storage
- `lib/crm.js`: etapele și mutările fișelor
- `lib/raspuns.js`: ajutoare comune pentru `api/`
- `public/comun.js`: formatarea datelor, folosită și pe server

## Baza de date
Schema în `supabase/schema.sql`, `tema2.sql`, `tema3.sql` (se aplică manual în SQL Editor). RLS activ, fără acces public.

## Teste și rulare locală
`npm test` (`test/*.test.mjs`, servicii externe simulate) · `npm run dev` (`scripts/local.mjs`, mod de probă).

## Altele (nu fac parte din aplicație)
`video/`, `reclama/`, `media/`: clipuri promo (Remotion) · `capturi/`: capturi de ecran · `scripts/*.sh`, `githooks/`: protecția vibe-flow.
