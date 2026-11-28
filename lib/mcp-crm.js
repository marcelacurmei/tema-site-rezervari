// Uneltele serverului MCP al CRM-ului (le folosește Claude Code prin /api/mcp).
import { cerereRest, v } from './supabase.js';
import { ETAPE, NUME_ETAPE, mutaClient, unClient } from './crm.js';
import { numarFactura } from './factura-pdf.js';
import { aziChisinau, adunaZile, formatOra, miezulNoptiiChisinau } from '../public/comun.js';

const ESTE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const ACTIVE = ['noua', 'contactat', 'confirmata'];
const ZI = 86400000;

const scurt = (c) => ({
  id: c.id, nume: c.nume, telefon: c.telefon, sursa: c.sursa, etapa: c.etapa, etapa_nume: NUME_ETAPE[c.etapa] || c.etapa,
  creat: formatOra(c.created_at), sosire: c.sosire || null, plecare: c.plecare || null, detalii: c.detalii || '',
});

const fara_diacritice = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const UNELTE = [
  {
    name: 'cereri_din_perioada',
    title: 'Cererile (fișele CRM) dintr-o perioadă',
    description: 'Lista fișelor din CRM create într-o perioadă (ora Chișinăului), cu sursa (Site, Telegram, Voce, Manual) și etapa. '
      + 'Dați fie `zile` (ultimele N zile, inclusiv azi), fie `de_la` și `pana_la` (AAAA-LL-ZZ, inclusiv). Fără nimic: doar azi.',
    inputSchema: {
      type: 'object',
      properties: {
        zile: { type: 'integer', minimum: 1, maximum: 366, description: 'Ultimele N zile, inclusiv azi (1 = doar azi).' },
        de_la: { type: 'string', description: 'Prima zi, AAAA-LL-ZZ' },
        pana_la: { type: 'string', description: 'Ultima zi (inclusiv), AAAA-LL-ZZ' },
        etapa: { type: 'string', enum: ETAPE, description: 'Opțional: doar fișele aflate acum pe această etapă' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'cauta_client',
    title: 'Caută un client',
    description: 'Caută în CRM după nume (o parte din nume, fără să conteze diacriticele) sau după telefon. '
      + 'Întoarce fișele găsite cu etapa, istoricul mutărilor și facturile.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string', minLength: 2, description: 'Numele sau telefonul (sau o parte din ele)' } },
      required: ['text'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'schimba_etapa',
    title: 'Mută fișa pe altă etapă',
    description: 'Mută fișa clientului pe altă etapă a pâlniei. Mutarea apare în istoricul fișei cu mențiunea „MCP”. '
      + 'Etape: noua = Cerere nouă, contactat = Contactat, confirmata = Rezervare confirmată (face singură factura), '
      + 'achitat = Achitat («Оплачено»), cazat = Cazat, refuz = Refuz. Dacă nu știți id-ul, folosiți întâi cauta_client.',
    inputSchema: {
      type: 'object',
      properties: {
        client_id: { type: 'integer', minimum: 1, description: 'Id-ul fișei (din cauta_client sau cereri_din_perioada)' },
        etapa: { type: 'string', enum: ETAPE },
      },
      required: ['client_id', 'etapa'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'fise_blocate',
    title: 'Fișe blocate pe o etapă',
    description: 'Fișele active (Cerere nouă, Contactat, Rezervare confirmată) care stau pe aceeași etapă de cel puțin N zile.',
    inputSchema: {
      type: 'object',
      properties: { zile: { type: 'integer', minimum: 1, maximum: 365, default: 2, description: 'De câte zile stau (implicit 2)' } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
];

class EroareUnealta extends Error {}

async function cereriDinPerioada({ zile, de_la, pana_la, etapa } = {}) {
  const azi = aziChisinau();
  let inceput; let sfarsit;
  if (zile !== undefined) {
    const n = Number(zile);
    if (!Number.isInteger(n) || n < 1 || n > 366) throw new EroareUnealta('`zile` trebuie să fie între 1 și 366.');
    inceput = adunaZile(azi, 1 - n); sfarsit = azi;
  } else {
    inceput = de_la || azi; sfarsit = pana_la || (de_la ? azi : azi);
  }
  if (!ESTE_DATA.test(inceput) || !ESTE_DATA.test(sfarsit)) throw new EroareUnealta('Datele se scriu AAAA-LL-ZZ, de exemplu 2026-11-28.');
  if (sfarsit < inceput) throw new EroareUnealta('`pana_la` e înainte de `de_la`.');
  if (etapa !== undefined && !ETAPE.includes(etapa)) throw new EroareUnealta(`Etapă necunoscută. Etape: ${ETAPE.join(', ')}.`);
  let cale = `clienti?select=*&created_at=gte.${v(miezulNoptiiChisinau(inceput))}&created_at=lt.${v(miezulNoptiiChisinau(adunaZile(sfarsit, 1)))}&order=created_at.desc,id.desc&limit=500`;
  if (etapa) cale += `&etapa=eq.${v(etapa)}`;
  const lista = await cerereRest(cale);
  const numara = (camp) => lista.reduce((m, c) => ({ ...m, [c[camp]]: (m[c[camp]] || 0) + 1 }), {});
  return { azi_la_chisinau: azi, perioada: { de_la: inceput, pana_la: sfarsit }, total: lista.length, pe_surse: numara('sursa'), pe_etape: numara('etapa'), fise: lista.map(scurt) };
}

async function cautaClient({ text } = {}) {
  const q = String(text ?? '').trim();
  if (q.length < 2) throw new EroareUnealta('Scrieți cel puțin 2 caractere.');
  const cifre = q.replace(/\D/g, '');
  const toti = await cerereRest('clienti?select=*&order=created_at.desc,id.desc&limit=1000');
  const qn = fara_diacritice(q);
  const gasiti = toti.filter((c) => fara_diacritice(c.nume).includes(qn)
    || (cifre.length >= 4 && String(c.telefon || '').replace(/\D/g, '').includes(cifre))).slice(0, 20);
  if (!gasiti.length) return { gasite: 0, fise: [], mesaj: `Niciun client nu se potrivește cu „${q}”.` };
  const ids = gasiti.map((c) => c.id).join(',');
  const [istoric, facturi] = await Promise.all([
    cerereRest(`istoric_etape?select=*&client_id=in.(${ids})&order=created_at.asc,id.asc`),
    cerereRest(`facturi?select=id,client_id,total,moneda,status,data,scadenta&client_id=in.(${ids})&order=id.desc`).catch(() => []),
  ]);
  return {
    gasite: gasiti.length,
    fise: gasiti.map((c) => ({
      ...scurt(c), notite: c.notite || '',
      istoric: istoric.filter((h) => h.client_id === c.id).map((h) => ({
        cand: formatOra(h.created_at), din: h.din_etapa ? NUME_ETAPE[h.din_etapa] : null, in: NUME_ETAPE[h.in_etapa], autor: h.sursa || 'Panou',
      })),
      facturi: facturi.filter((f) => f.client_id === c.id).map((f) => ({ numar: numarFactura(f.id), total: `${f.total} ${f.moneda}`, status: f.status, scadenta: f.scadenta })),
    })),
  };
}

async function schimbaEtapa({ client_id, etapa } = {}) {
  const id = Number(client_id);
  if (!Number.isInteger(id) || id < 1) throw new EroareUnealta('`client_id` lipsește sau e greșit.');
  if (!ETAPE.includes(etapa)) throw new EroareUnealta(`Etapă necunoscută. Etape: ${ETAPE.join(', ')}.`);
  const vechi = await unClient(id);
  if (!vechi) throw new EroareUnealta(`Fișa ${id} nu există.`);
  if (vechi.etapa === etapa) return { mesaj: `${vechi.nume} este deja pe etapa „${NUME_ETAPE[etapa]}”. Nu am schimbat nimic.`, fisa: scurt(vechi) };
  const nou = await mutaClient(id, etapa, { autor: 'MCP' });
  let mesaj = `${nou.nume}: „${NUME_ETAPE[vechi.etapa]}” → „${NUME_ETAPE[etapa]}”. Mutarea apare în istoricul fișei cu mențiunea MCP.`;
  if (nou.factura_auto?.id) mesaj += nou.factura_auto.noua ? ` S-a emis automat factura ${numarFactura(nou.factura_auto.id)}.` : ` Factura automată ${numarFactura(nou.factura_auto.id)} exista deja, nu s-a făcut alta.`;
  return { mesaj, fisa: scurt(nou) };
}

async function fiseBlocate({ zile = 2 } = {}) {
  const n = Number(zile);
  if (!Number.isInteger(n) || n < 1 || n > 365) throw new EroareUnealta('`zile` trebuie să fie între 1 și 365.');
  const active = await cerereRest(`clienti?select=*&etapa=in.(${ACTIVE.join(',')})&order=created_at.asc&limit=500`);
  if (!active.length) return { zile: n, total: 0, fise: [] };
  const istoric = await cerereRest(`istoric_etape?select=client_id,created_at&client_id=in.(${active.map((c) => c.id).join(',')})&order=created_at.asc`);
  const ultima = new Map();
  for (const h of istoric) ultima.set(h.client_id, h.created_at);
  const acum = Date.now();
  const fise = active.map((c) => {
    const din = ultima.get(c.id) || c.created_at;
    return { ...scurt(c), pe_etapa_din: formatOra(din), zile_pe_etapa: Math.floor((acum - Date.parse(din)) / ZI) };
  }).filter((c) => c.zile_pe_etapa >= n).sort((a, b) => b.zile_pe_etapa - a.zile_pe_etapa);
  return { zile: n, total: fise.length, fise };
}

const FUNCTII = { cereri_din_perioada: cereriDinPerioada, cauta_client: cautaClient, schimba_etapa: schimbaEtapa, fise_blocate: fiseBlocate };

/** Rulează o unealtă și întoarce rezultatul în forma cerută de MCP. */
export async function ruleazaUnealta(nume, argumente) {
  const fn = FUNCTII[nume];
  if (!fn) return null;
  try {
    const rezultat = await fn(argumente || {});
    return { content: [{ type: 'text', text: JSON.stringify(rezultat, null, 2) }], structuredContent: rezultat, isError: false };
  } catch (e) {
    if (!(e instanceof EroareUnealta)) console.error(`MCP ${nume}:`, e.message);
    return { content: [{ type: 'text', text: e instanceof EroareUnealta ? e.message : `Eroare la baza de date: ${e.message.slice(0, 200)}` }], isError: true };
  }
}
