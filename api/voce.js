// POST /api/voce – agentul vocal (ElevenLabs) lasă aici cererea: nume, telefon, rezumatul discuției.
// Adresa e protejată cu un secret: antetul „X-Voce-Secret” trebuie să fie egal cu VOCE_SECRET din Vercel.
import { timingSafeEqual, createHash } from 'node:crypto';
import { corp, fara_cache, metodaNepermisa } from '../lib/raspuns.js';
import { creeazaClient } from '../lib/crm.js';
import { trimiteTelegram, escHtml } from '../lib/telegram.js';
import { curataTelefon, aziChisinau, adunaZile } from '../public/comun.js';

const amprenta = (t) => createHash('sha256').update(String(t)).digest();
export function secretBun(primit, asteptat = process.env.VOCE_SECRET) {
  const ok = String(asteptat || '').trim();
  if (ok.length < 16 || !primit) return false;
  return timingSafeEqual(amprenta(String(primit).trim()), amprenta(ok));
}

const esteData = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T00:00:00Z`));

export default async function handler(req, res) {
  fara_cache(res);
  if (req.method !== 'POST') return metodaNepermisa(res, ['POST']);
  if (!secretBun(req.headers['x-voce-secret'])) return res.status(401).json({ ok: false, eroare: 'Acces interzis' });

  const d = corp(req);
  const nume = String(d.nume ?? '').trim().replace(/\s+/g, ' ');
  const telefon = curataTelefon(d.telefon);
  const rezumat = String(d.rezumat ?? '').trim().slice(0, 900);
  const erori = {};
  if (nume.length < 2 || nume.length > 100 || !/\p{L}/u.test(nume)) erori.nume = 'Numele lipsește sau e prea scurt.';
  if (!/^\+?\d{7,15}$/.test(telefon)) erori.telefon = 'Telefonul trebuie să aibă între 7 și 15 cifre.';
  if (rezumat.length < 5) erori.rezumat = 'Lipsește rezumatul discuției.';
  if (Object.keys(erori).length) {
    // Agentul primește mesajul și îl roagă pe client să repete.
    return res.status(400).json({ ok: false, erori, mesaj_pentru_agent: `Cererea NU a fost salvată: ${Object.values(erori).join(' ')} Cereți clientului datele corecte și încercați din nou.` });
  }

  // Datele sejurului sunt opționale; le păstrăm doar dacă sunt corecte.
  const azi = aziChisinau();
  let sosire = esteData(d.sosire) ? d.sosire : null;
  let plecare = esteData(d.plecare) ? d.plecare : null;
  if (!sosire || !plecare || plecare <= sosire || sosire < azi || sosire > adunaZile(azi, 730)) { sosire = null; plecare = null; }
  const oaspeti = [1, 2, 3].includes(Number(d.oaspeti)) ? Number(d.oaspeti) : null;

  let detalii = `🎙️ Discuție cu agentul vocal:\n${rezumat}`;
  if (sosire) detalii += `\nPerioada: ${sosire} – ${plecare}${oaspeti ? `, oaspeți: ${oaspeti}` : ''}`;

  try {
    const client = await creeazaClient({ nume, telefon, sursa: 'Voce', detalii: detalii.slice(0, 1000), sosire, plecare, oaspeti });
    try {
      await trimiteTelegram([
        `🎙️ <b>Cerere nouă prin agentul vocal</b> (fișa #${client.id})`, '',
        `👤 <b>Nume:</b> ${escHtml(nume)}`, `📞 <b>Telefon:</b> ${escHtml(telefon)}`,
        `💬 <b>Rezumat:</b> ${escHtml(rezumat)}`,
      ].join('\n'));
    } catch (e) { console.error('Telegram (voce):', e.message); }
    return res.status(200).json({ ok: true, id: client.id, mesaj_pentru_agent: `Cererea a fost înregistrată cu numărul ${client.id}. Gazda îl sună pe client în curând.` });
  } catch (e) {
    console.error('Voce – eroare:', e.message);
    return res.status(500).json({ ok: false, mesaj_pentru_agent: 'Cererea nu s-a putut salva din cauza unei erori tehnice. Rugați clientul să completeze formularul de pe site.' });
  }
}
