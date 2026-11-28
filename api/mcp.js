// /api/mcp – serverul MCP al CRM-ului (Streamable HTTP, fără sesiuni: fiecare cerere POST e completă).
// Acces doar cu tokenul din variabila de mediu MCP_TOKEN: antetul „Authorization: Bearer <token>”.
// Fără token sau cu token greșit → 401.
import { timingSafeEqual, createHash } from 'node:crypto';
import { corp, fara_cache } from '../lib/raspuns.js';
import { UNELTE, ruleazaUnealta } from '../lib/mcp-crm.js';

const VERSIUNI = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'crm-airport-boutique', title: 'CRM Airport Boutique Residence', version: '1.0.0' };
const INSTRUCTIUNI = 'CRM-ul gazdei Airport Boutique Residence (Chișinău). Fișele sunt clienții/cererile, pe etape: '
  + 'Cerere nouă → Contactat → Rezervare confirmată → Achitat → Cazat, plus Refuz. Datele sunt pe ora Chișinăului. '
  + 'Pentru „mută-l pe X” căutați întâi clientul cu cauta_client, apoi schimba_etapa cu id-ul lui.';

const amprenta = (t) => createHash('sha256').update(String(t)).digest();

/** Compară tokenul în timp constant (nu se poate ghici literă cu literă). */
export function tokenBun(antet, asteptat = process.env.MCP_TOKEN) {
  const ok = String(asteptat || '').trim();
  if (ok.length < 16) return false; // fără token setat pe server, nu intră nimeni
  const primit = String(antet || '').replace(/^Bearer\s+/i, '').trim();
  return Boolean(primit) && timingSafeEqual(amprenta(primit), amprenta(ok));
}

const eroare = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function trateaza(m) {
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return eroare(m?.id, -32600, 'Cerere JSON-RPC greșită');
  const areId = m.id !== undefined && m.id !== null;
  if (!areId) return null; // notificări (de ex. notifications/initialized): nu au răspuns
  const p = m.params || {};
  switch (m.method) {
    case 'initialize':
      return {
        jsonrpc: '2.0', id: m.id,
        result: {
          protocolVersion: VERSIUNI.includes(p.protocolVersion) ? p.protocolVersion : VERSIUNI[1],
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER,
          instructions: INSTRUCTIUNI,
        },
      };
    case 'ping':
      return { jsonrpc: '2.0', id: m.id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id: m.id, result: { tools: UNELTE } };
    case 'tools/call': {
      const r = await ruleazaUnealta(p.name, p.arguments);
      if (!r) return eroare(m.id, -32602, `Unealtă necunoscută: ${p.name}`);
      return { jsonrpc: '2.0', id: m.id, result: r };
    }
    case 'resources/list':
      return { jsonrpc: '2.0', id: m.id, result: { resources: [] } };
    case 'prompts/list':
      return { jsonrpc: '2.0', id: m.id, result: { prompts: [] } };
    default:
      return eroare(m.id, -32601, `Metodă necunoscută: ${m.method}`);
  }
}

export default async function handler(req, res) {
  fara_cache(res);
  if (!tokenBun(req.headers.authorization)) {
    return res.status(401).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Acces interzis: lipsește tokenul sau e greșit (Authorization: Bearer …)' } });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json(eroare(null, -32000, 'Folosiți POST (serverul nu deschide flux SSE)'));
  }
  const d = typeof req.body === 'string' || (req.body && typeof req.body === 'object') ? corp(req) : null;
  if (!d || (typeof d !== 'object')) return res.status(400).json(eroare(null, -32700, 'JSON greșit'));
  const lot = Array.isArray(d) ? d : [d];
  if (!lot.length) return res.status(400).json(eroare(null, -32600, 'Lot gol'));
  const raspunsuri = (await Promise.all(lot.map(trateaza))).filter(Boolean);
  if (!raspunsuri.length) return res.status(202).end();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(200).send(JSON.stringify(Array.isArray(d) ? raspunsuri : raspunsuri[0]));
}
