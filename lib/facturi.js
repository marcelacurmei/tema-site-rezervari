// Facturile din CRM: se fac din fișa clientului (buton) sau singure la „Rezervare confirmată”.
// Numărul vine din baza de date (crește singur, nu se repetă). PDF-ul stă în Supabase Storage, privat.
import { cerereRest, incarcaFisier, linkuriTemporare, v } from './supabase.js';
import { mutaClient, unClient } from './crm.js';
import { pdfFactura, numarFactura } from './factura-pdf.js';
import { trimiteDocument, escHtml } from './telegram.js';
import { OFERTA, pretNoapte } from '../public/oferta.js';
import { aziChisinau, adunaZile, noptiIntre, formatData } from '../public/comun.js';

export const ZILE_PLATA = 3;
export { numarFactura };

/** Pozițiile propuse: nopțile din cerere (sau 1 noapte, dacă nu știm datele). */
export async function pozitiiImplicite(client) {
  let { sosire, plecare } = client;
  if ((!sosire || !plecare) && client.cerere_id) {
    const [c] = await cerereRest(`cereri?select=sosire,plecare&id=eq.${v(client.cerere_id)}`);
    if (c) ({ sosire, plecare } = c);
  }
  const nopti = sosire && plecare ? Math.max(1, noptiIntre(sosire, plecare)) : 1;
  const perioada = sosire && plecare ? `, ${formatData(sosire)}–${formatData(plecare)}` : '';
  return [{ denumire: `Cazare studio${perioada}`, cantitate: nopti, unitate: nopti === 1 ? 'noapte' : 'nopți', pret: pretNoapte(nopti) }];
}

/** Verifică pozițiile primite din panou. Întoarce lista curată sau aruncă o eroare cu mesaj clar. */
export function curataPozitii(lista) {
  if (!Array.isArray(lista) || !lista.length || lista.length > 10) throw new Error('Factura trebuie să aibă între 1 și 10 poziții.');
  return lista.map((p) => {
    const denumire = String(p.denumire ?? '').trim().slice(0, 120);
    const cantitate = Number(p.cantitate);
    const pret = Math.round(Number(p.pret) * 100) / 100;
    if (!denumire) throw new Error('Fiecare poziție are nevoie de o denumire.');
    if (!Number.isFinite(cantitate) || cantitate <= 0 || cantitate > 365) throw new Error('Cantitate greșită.');
    if (!Number.isFinite(pret) || pret < 0 || pret > 1e6) throw new Error('Preț greșit.');
    return { denumire, cantitate, unitate: String(p.unitate ?? '').slice(0, 20), pret };
  });
}

async function facturaAuto(clientId) {
  const [f] = await cerereRest(`facturi?select=*&client_id=eq.${v(clientId)}&motiv=eq.auto`);
  return f || null;
}

/**
 * Face o factură pentru fișa `clientId`: rând în baza de date (de aici numărul), PDF, trimitere pe Telegram.
 * motiv 'auto' = la schimbarea etapei; dacă fișa are deja factură automată, o întoarce pe aceea (noua: false).
 */
export async function emiteFactura(clientId, { motiv = 'buton', pozitii } = {}) {
  const client = await unClient(clientId);
  if (!client) throw Object.assign(new Error('Clientul nu există'), { cod: 404 });
  if (motiv === 'auto') {
    const exista = await facturaAuto(clientId);
    if (exista) return { factura: exista, noua: false };
  }
  const poz = pozitii ? curataPozitii(pozitii) : await pozitiiImplicite(client);
  const total = Math.round(poz.reduce((s, p) => s + p.cantitate * p.pret, 0) * 100) / 100;
  const azi = aziChisinau();
  let factura;
  try {
    [factura] = await cerereRest('facturi', {
      method: 'POST', prefer: 'return=representation',
      body: {
        client_id: client.id, motiv, data: azi, scadenta: adunaZile(azi, ZILE_PLATA),
        client_nume: client.nume, client_telefon: client.telefon || '', pozitii: poz, total, moneda: OFERTA.moneda,
      },
    });
  } catch (e) {
    // Două mutări aproape simultane: baza de date nu lasă a doua factură automată.
    if (motiv === 'auto' && /23505|duplicate|409/.test(e.message)) return { factura: await facturaAuto(clientId), noua: false };
    throw e;
  }

  const pdf = await pdfFactura(factura);
  const cale = `${azi.slice(0, 7)}/${numarFactura(factura.id)}.pdf`;
  await incarcaFisier('facturi', cale, pdf, 'application/pdf');
  [factura] = await cerereRest(`facturi?id=eq.${v(factura.id)}`, { method: 'PATCH', body: { fisier_cale: cale }, prefer: 'return=representation' });

  try {
    factura = await trimiteFactura(factura, client, pdf);
  } catch (e) {
    console.error('Factura nu a plecat pe Telegram:', e.message);
    factura.eroare_trimitere = e.message;
  }
  return { factura, noua: true };
}

/** Trimite PDF-ul: clientului, dacă a scris din Telegram; altfel gazdei, ca să-l trimită ea pe WhatsApp / Viber. */
export async function trimiteFactura(factura, client, pdf) {
  const nr = numarFactura(factura.id);
  const total = `${Number(factura.total).toLocaleString('ro-RO')} ${factura.moneda}`;
  let catre;
  if (client.telegram_id) {
    await trimiteDocument(client.telegram_id, pdf, `${nr}.pdf`,
      `🧾 <b>Factura ${nr}</b> – Airport Boutique Residence\n`
      + `Total: <b>${total}</b>, de achitat până la ${formatData(factura.scadenta)}.\n`
      + `Счёт ${nr}: ${total}, оплатить до ${formatData(factura.scadenta)}. Mulțumim! / Спасибо!`);
    catre = 'client (Telegram)';
  } else {
    const chat = (process.env.TELEGRAM_CHAT_ID || '').trim();
    if (!chat) throw new Error('Lipsește TELEGRAM_CHAT_ID');
    await trimiteDocument(chat, pdf, `${nr}.pdf`,
      `🧾 <b>Factura ${nr}</b> pentru ${escHtml(client.nume)}${client.telefon ? ` (${escHtml(client.telefon)})` : ''}\n`
      + `Total: <b>${total}</b>. Clientul nu are Telegram legat de fișă: trimiteți-i PDF-ul pe WhatsApp sau Viber.`);
    catre = 'gazdă (Telegram)';
  }
  const [f] = await cerereRest(`facturi?id=eq.${v(factura.id)}`, {
    method: 'PATCH', body: { trimisa_la: new Date().toISOString(), trimisa_catre: catre }, prefer: 'return=representation',
  });
  return f;
}

export async function facturileClientului(clientId) {
  const lista = await cerereRest(`facturi?select=*&client_id=eq.${v(clientId)}&order=id.desc`);
  const linkuri = await linkuriTemporare('facturi', lista.map((f) => f.fisier_cale).filter(Boolean));
  return lista.map((f) => ({ ...f, numar: numarFactura(f.id), link: linkuri[f.fisier_cale] || null }));
}

async function oFactura(id) {
  const [f] = await cerereRest(`facturi?select=*&id=eq.${v(id)}`);
  return f || null;
}

/** Marchează factura achitată și mută fișa pe etapa „Achitat”. Refacem și PDF-ul, cu statusul nou. */
export async function marcheazaAchitata(id) {
  const vechi = await oFactura(id);
  if (!vechi) return null;
  let f = vechi;
  if (vechi.status !== 'achitata') {
    [f] = await cerereRest(`facturi?id=eq.${v(id)}`, {
      method: 'PATCH', body: { status: 'achitata', achitata_la: new Date().toISOString() }, prefer: 'return=representation',
    });
    if (f.fisier_cale) {
      const cale = f.fisier_cale.replace(/\.pdf$/, '-achitata.pdf');
      await incarcaFisier('facturi', cale, await pdfFactura(f), 'application/pdf');
      [f] = await cerereRest(`facturi?id=eq.${v(id)}`, { method: 'PATCH', body: { fisier_cale: cale }, prefer: 'return=representation' });
    }
  }
  // Fișa trece pe „Achitat”; dacă oaspetele e deja cazat, nu o întoarcem înapoi.
  const acum = await unClient(f.client_id);
  const client = acum && acum.etapa === 'cazat' ? acum : await mutaClient(f.client_id, 'achitat', { autor: 'Factură' });
  return { factura: f, client };
}

/** Trimite din nou PDF-ul existent. */
export async function retrimite(id) {
  const f = await oFactura(id);
  if (!f) return null;
  const client = await unClient(f.client_id);
  const pdf = await pdfFactura(f);
  return trimiteFactura(f, client, pdf);
}
