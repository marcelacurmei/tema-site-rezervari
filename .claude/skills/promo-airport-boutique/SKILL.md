---
name: promo-airport-boutique
description: >-
  Stilul video „Airport Boutique” pentru clipuri promo verticale (9:16, 1080×1920) ale studioului de lângă aeroportul
  din Chișinău: poze reale plimbate lent, titlu serif alb cu linie aurie, subtitrare verde-închis = exact textul vocii,
  voce ElevenLabs, muzică lounge proprie mai încet sub voce, îndemn final cu adresa site-ului. Folosește-l când se cere
  „fă un video / reel / story / ролик / promo în stilul nostru” pentru Airport Boutique Residence.
---

# Video promo în stilul Airport Boutique

Proiectul Remotion e în `video/` (din rădăcina repo-ului). Componenta comună este `video/src/Promo.tsx`, stilul în
`video/src/stil.ts`. **Nu schimba stilul** ca să faci un clip nou: scrii doar un scenariu nou. Pentru regulile generale
Remotion folosește și skill-ul `remotion-best-practices`.

## Stilul (nu se negociază)

| Element | Regula |
|---|---|
| Format | 1080×1920, 30 fps, H.264, sub 50 MB |
| Culori | verde `#1f3a3d` (fundal, cutii), auriu `#e9c46a` (linia de sub titlu, progres, butonul cu adresa), alb pentru text |
| Fonturi | titluri Playfair Display 700 (100 px, ultima scenă 112 px); text Inter 600 (54 px). Minim 44 px pentru orice text important |
| Zona sigură | 80 px stânga/dreapta, 110 px sus, ≥ 200 px jos |
| Poze | doar poze reale din `video/public/poze/` (seria Pexels a studioului, vezi `media/pexels/SURSA.md`); poza ocupă partea de sus (1320 px) și se plimbă lent pe orizontală în jurul punctului `focus` (0 = stânga, 100 = dreapta), apoi se topește în verde |
| Așezare | sus: poza; jos, pe verde: titlul, subtitrarea și bara de progres – textul nu acoperă niciodată camera. În scena finală poza e întunecată cu 50 % |
| Sus | sigla-căsuță + „AIRPORT BOUTIQUE RESIDENCE” + o etichetă aurie scurtă |
| Titlu | 2–4 cuvinte, intră de jos, apoi linia aurie se întinde |
| Subtitrare | cutie verde semitransparentă cu margine aurie; **textul e identic cu ce spune vocea** |
| Ritm | vocea începe la 0,35 s în scenă, scena mai ține 0,9 s după voce, trecere prin estompare de 10 cadre |
| Muzică | `muzica/lounge.m4a` (compusă de noi, fără drepturi de autor); volum 0,30, sub voce 0,09; se stinge la final |
| Final | mereu îndemn: titlu „Бронируйте напрямую” / „Rezervați direct”, pastila aurie cu `tema-site-rezervari.vercel.app` și Telegram `@airport_boutique_cereri_bot` |
| Ton | calm, concret, fără superlative goale; o idee pe scenă; o propoziție scurtă de voce (≤ 10 cuvinte) |

## Cum faci un clip nou (pași)

1. **Scenariul.** Creează `video/src/<nume>.json` după modelul `video/src/scenariu.json`:
   `limba` (ru / ro / en), `url`, `folderVoce` (de ex. `voce-<nume>`) și `scene` – fiecare cu `id`, `poza`
   (`poze/<id>.jpg`), `focus`, `titlu`, `text` (ce spune vocea). Ultima scenă e îndemnul.
   Durată: aproximativ 0,35 + durata vocii + 0,9 s pe scenă. Pentru 10–15 s: 3 scene, câte o propoziție scurtă.
2. **Vocea.** Din `video/`: `node scripts/voce.mjs src/<nume>.json` – face `public/<folderVoce>/<id>.mp3` și
   `src/<nume>.durate.json` (cheia ElevenLabs se citește din `.env.local`, nu o afișa niciodată).
   Pentru aceeași voce ca în clipul principal, dă ca al doilea argument `voce` din `src/scenariu.durate.json`.
3. **Compoziția.** În `video/src/Root.tsx` adaugă încă un `<Composition>` cu `component={Promo}`, importă JSON-urile
   noului scenariu și pune `defaultProps` inline, exact ca la compoziția `Promo` (același `muzica`, `telegram`, `eticheta`,
   alt `folderVoce`). Durata: `durataTotala(scenariu.scene, durate.durate, 30)`.
4. **Verifică.** `npx tsc --noEmit`, apoi câteva cadre: `npx remotion still <Id> out/x.png --frame=N` și uită-te la ele
   (text lizibil, nimic tăiat, subtitrarea = vocea).
5. **Randează.** `npx remotion render <Id> out/<nume>.mp4 --codec=h264 --crf=23` și verifică mărimea (`ls -la`) –
   trebuie sub 50 MB; dacă nu, `--crf=26`.
6. **Raportează** durata (secunde), mărimea fișierului și calea.

## Ce să nu faci

- Nu folosi poze inventate sau generate în locul celor reale; nu schimba culorile/fonturile.
- Nu pune text pe ecran care nu se aude (în afară de titlu, etichetă și adresa din final).
- Nu scrie cheia ElevenLabs în cod, în chat sau în fișiere din proiect.
