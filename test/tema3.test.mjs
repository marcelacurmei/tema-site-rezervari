// Tema 3: server MCP cu token, agentul vocal (sursa „Voce”, secret), facturi PDF fără dubluri.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { instaleazaFals, CONT_PROBA } from '../scripts/fals.mjs';
import { apeleaza } from '../scripts/apel.mjs';
import { aziChisinau, adunaZile } from '../public/comun.js';
import cerere from '../api/cerere.js';
import login from '../api/admin/login.js';
import crm from '../api/admin/crm.js';
import facturi from '../api/admin/facturi.js';
import mcp from '../api/mcp.js';
import voce from '../api/voce.js';

const TOKEN = 'mcp-proba-0123456789abcdef';
const SECRET = 'voce-proba-0123456789abcdef';
let stare;
beforeEach(() => {
  stare = instaleazaFals({ tacut: true });
  process.env.MCP_TOKEN = TOKEN;
  process.env.VOCE_SECRET = SECRET;
});

const azi = aziChisinau();
const bun = (x = {}) => ({ nume: 'Ion Popescu', telefon: '+373 69 123 456', sosire: adunaZile(azi, 3), plecare: adunaZile(azi, 5), oaspeti: '2', comentariu: '', limba: 'ro', ...x });

async function logat() {
  const r = await apeleaza(login, { method: 'POST', body: { email: CONT_PROBA.email, parola: CONT_PROBA.parola } });
  return { authorization: `Bearer ${r.date.token}` };
}
const rpc = (method, params, id = 1, headers = { authorization: `Bearer ${TOKEN}` }) => apeleaza(mcp, { method: 'POST', headers, body: { jsonrpc: '2.0', id, method, params } });
const unealta = async (name, args) => {
  const r = await rpc('tools/call', { name, arguments: args });
  assert.equal(r.status, 200);
  return r.date.result;
};

// ---------- 5. Server MCP ----------
test('MCP: fără token sau cu token greșit → 401, iar fără MCP_TOKEN pe server nu intră nimeni', async () => {
  assert.equal((await rpc('tools/list', {}, 1, {})).status, 401);
  assert.equal((await rpc('tools/list', {}, 1, { authorization: 'Bearer gresit' })).status, 401);
  assert.equal((await apeleaza(mcp, { method: 'GET' })).status, 401);
  delete process.env.MCP_TOKEN;
  assert.equal((await rpc('tools/list', {}, 1, { authorization: 'Bearer ' })).status, 401);
});

test('MCP: initialize, notificarea fără răspuns și lista de unelte (cel puțin 3)', async () => {
  const i = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'proba', version: '1' } });
  assert.equal(i.status, 200);
  assert.equal(i.date.result.protocolVersion, '2025-06-18');
  assert.ok(i.date.result.capabilities.tools);
  const n = await apeleaza(mcp, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: { jsonrpc: '2.0', method: 'notifications/initialized' } });
  assert.equal(n.status, 202);
  const l = await rpc('tools/list', {});
  const nume = l.date.result.tools.map((t) => t.name);
  for (const t of ['cereri_din_perioada', 'cauta_client', 'schimba_etapa']) assert.ok(nume.includes(t), t);
  assert.equal((await rpc('nu/exista', {})).date.error.code, -32601);
});

test('MCP: cererile de azi, căutarea clientului și mutarea apar în istoric cu „MCP”', async () => {
  await apeleaza(cerere, { method: 'POST', body: bun() });
  await apeleaza(cerere, { method: 'POST', body: bun({ nume: 'Maria Țurcanu', telefon: '+373 79 555 111' }) });

  const azi1 = await unealta('cereri_din_perioada', { zile: 1 });
  assert.equal(azi1.structuredContent.total, 2);
  assert.equal(azi1.structuredContent.pe_surse.Site, 2);
  const ieri = await unealta('cereri_din_perioada', { de_la: adunaZile(azi, -3), pana_la: adunaZile(azi, -1) });
  assert.equal(ieri.structuredContent.total, 0);
  assert.equal((await unealta('cereri_din_perioada', { de_la: 'ieri' })).isError, true);

  const gasit = await unealta('cauta_client', { text: 'turcanu' });
  assert.equal(gasit.structuredContent.gasite, 1);
  const maria = gasit.structuredContent.fise[0];
  assert.equal(maria.nume, 'Maria Țurcanu');
  assert.equal((await unealta('cauta_client', { text: '555 111' })).structuredContent.gasite, 1);

  const m = await unealta('schimba_etapa', { client_id: maria.id, etapa: 'contactat' });
  assert.equal(m.isError, false);
  assert.match(m.structuredContent.mesaj, /MCP/);
  const ist = stare.tabele.istoric_etape.filter((h) => h.client_id === maria.id);
  assert.deepEqual(ist.map((h) => [h.in_etapa, h.sursa]), [['noua', 'Panou'], ['contactat', 'MCP']]);
  assert.equal((await unealta('schimba_etapa', { client_id: 999, etapa: 'cazat' })).isError, true);
  assert.equal((await unealta('schimba_etapa', { client_id: maria.id, etapa: 'oplaceno' })).isError, true);
});

test('MCP: fișele blocate pe etapă de mai multe zile', async () => {
  await apeleaza(cerere, { method: 'POST', body: bun() });
  const veche = new Date(Date.now() - 5 * 86400000).toISOString();
  stare.tabele.clienti[0].created_at = veche;
  stare.tabele.istoric_etape[0].created_at = veche;
  await apeleaza(cerere, { method: 'POST', body: bun({ nume: 'Nou Azi' }) });
  const r = await unealta('fise_blocate', { zile: 3 });
  assert.equal(r.structuredContent.total, 1);
  assert.equal(r.structuredContent.fise[0].nume, 'Ion Popescu');
  assert.ok(r.structuredContent.fise[0].zile_pe_etapa >= 5);
});

// ---------- 4. Agentul vocal ----------
test('Voce: fără secret → 401, nimic salvat; cu secret → fișă cu sursa „Voce” și rezumat', async () => {
  const date = { nume: 'Olga Rusu', telefon: '+373 68 000 111', rezumat: 'Vrea 2 nopți în decembrie, întreabă de transfer.' };
  assert.equal((await apeleaza(voce, { method: 'POST', body: date })).status, 401);
  assert.equal((await apeleaza(voce, { method: 'POST', body: date, headers: { 'x-voce-secret': 'gresit' } })).status, 401);
  assert.equal(stare.tabele.clienti.length, 0);

  const gresit = await apeleaza(voce, { method: 'POST', body: { ...date, telefon: '12' }, headers: { 'x-voce-secret': SECRET } });
  assert.equal(gresit.status, 400);
  assert.match(gresit.date.mesaj_pentru_agent, /NU a fost salvată/);

  const r = await apeleaza(voce, { method: 'POST', body: { ...date, sosire: adunaZile(azi, 10), plecare: adunaZile(azi, 12), oaspeti: 2 }, headers: { 'x-voce-secret': SECRET } });
  assert.equal(r.status, 200);
  const c = stare.tabele.clienti[0];
  assert.equal(c.sursa, 'Voce');
  assert.equal(c.telefon, '+37368000111');
  assert.match(c.detalii, /transfer/);
  assert.equal(c.sosire, adunaZile(azi, 10));
  assert.equal(stare.tabele.istoric_etape[0].sursa, 'Voce');
  assert.equal(stare.telegram.length, 1);
});

// ---------- 6. Facturi ----------
test('Facturi: butonul face PDF cu număr nou, lista clientului, trimisă pe Telegram; numerele nu se repetă', async () => {
  await apeleaza(cerere, { method: 'POST', body: bun() });
  const h = await logat();
  const id = stare.tabele.clienti[0].id;

  const fara = await apeleaza(facturi, { method: 'POST', body: { client_id: id } });
  assert.equal(fara.status, 401);

  const l0 = await apeleaza(facturi, { method: 'GET', headers: h, query: { client_id: String(id) } });
  assert.equal(l0.date.facturi.length, 0);
  assert.equal(l0.date.pozitii_propuse[0].cantitate, 2);

  const a = await apeleaza(facturi, { method: 'POST', headers: h, body: { client_id: id } });
  assert.equal(a.status, 201);
  const b = await apeleaza(facturi, { method: 'POST', headers: h, body: { client_id: id, pozitii: [{ denumire: 'Cazare', cantitate: 1, pret: 1500 }, { denumire: 'Transfer aeroport', cantitate: 1, pret: 250 }] } });
  assert.notEqual(a.date.factura.id, b.date.factura.id);
  assert.equal(Number(b.date.factura.total), 1750);
  assert.equal(a.date.factura.status, 'neachitata');

  const pdf = stare.fisiere.get(`facturi/${a.date.factura.fisier_cale}`);
  assert.ok(pdf && pdf.octeti.subarray(0, 5).toString() === '%PDF-');
  assert.equal(pdf.tip, 'application/pdf');

  // Clientul de pe site nu are Telegram: PDF-ul ajunge la gazdă, cu rugămintea să-l trimită.
  assert.equal(stare.documente.length, 2);
  assert.equal(stare.documente[0].chat_id, '42');
  assert.equal(a.date.factura.trimisa_catre, 'gazdă (Telegram)');

  const l = await apeleaza(facturi, { method: 'GET', headers: h, query: { client_id: String(id) } });
  assert.deepEqual(l.date.facturi.map((f) => f.numar), ['ABR-00002', 'ABR-00001']);
  assert.ok(l.date.facturi[0].link);

  const rau = await apeleaza(facturi, { method: 'POST', headers: h, body: { client_id: id, pozitii: [{ denumire: '', cantitate: 1, pret: 1 }] } });
  assert.equal(rau.status, 400);
});

test('Facturi: automat la „Rezervare confirmată”, fără dublură la a doua intrare pe etapă; achitată → „Achitat”', async () => {
  const h = await logat();
  // Clientul vine din Telegram, deci factura pleacă direct la el.
  const nou = await apeleaza(crm, { method: 'POST', headers: h, body: { nume: 'Olena K', telefon: '+380 67 123 4567' } });
  const id = nou.date.client.id;
  stare.tabele.clienti[0].telegram_id = 555;

  const m1 = await apeleaza(crm, { method: 'PATCH', headers: h, body: { id, etapa: 'confirmata' } });
  assert.equal(m1.status, 200);
  assert.equal(m1.date.client.factura_auto.noua, true);
  assert.equal(stare.tabele.facturi.length, 1);
  assert.equal(stare.documente[0].chat_id, '555');

  await apeleaza(crm, { method: 'PATCH', headers: h, body: { id, etapa: 'contactat' } });
  const m2 = await apeleaza(crm, { method: 'PATCH', headers: h, body: { id, etapa: 'confirmata' } });
  assert.equal(m2.date.client.factura_auto.noua, false);
  assert.equal(stare.tabele.facturi.length, 1, 'a doua intrare pe etapă nu face altă factură');

  const fid = stare.tabele.facturi[0].id;
  const p = await apeleaza(facturi, { method: 'PATCH', headers: h, body: { id: fid, status: 'achitata' } });
  assert.equal(p.status, 200);
  assert.equal(p.date.factura.status, 'achitata');
  assert.ok(p.date.factura.achitata_la);
  assert.match(p.date.factura.fisier_cale, /-achitata\.pdf$/);
  assert.equal(stare.tabele.clienti[0].etapa, 'achitat');
  const ultim = stare.tabele.istoric_etape.at(-1);
  assert.deepEqual([ultim.din_etapa, ultim.in_etapa, ultim.sursa], ['confirmata', 'achitat', 'Factură']);
});
