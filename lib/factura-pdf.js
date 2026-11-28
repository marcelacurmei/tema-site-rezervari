// Factura ca PDF (A4), cu litere românești și rusești. Doar pe server.
import { readFileSync } from 'node:fs';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { formatData } from '../public/comun.js';

const FONT = readFileSync(new URL('./fonturi/DejaVuSans.ttf', import.meta.url));
const FONT_BOLD = readFileSync(new URL('./fonturi/DejaVuSans-Bold.ttf', import.meta.url));

// Datele vânzătorului – DE EXEMPLU (tema 3), nu sunt rechizite reale.
export const FURNIZOR = {
  nume: 'Airport Boutique Residence (exemplu)',
  idno: '1000000000000',
  adresa: 'str. Europa 7, Satul German, Chișinău',
  banca: 'Banca Exemplu SA',
  iban: 'MD00EX000000000000000000',
  telefon: '+373 60 000 000',
};

const VERDE = rgb(0.12, 0.23, 0.24);
const AURIU = rgb(0.91, 0.77, 0.42);
const GRI = rgb(0.42, 0.45, 0.47);
const LINIE = rgb(0.85, 0.86, 0.87);

export const numarFactura = (id) => `ABR-${String(id).padStart(5, '0')}`;
const bani = (x) => Number(x).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Face PDF-ul facturii și întoarce octeții (Uint8Array). */
export async function pdfFactura(f) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(FONT, { subset: true });
  const bold = await doc.embedFont(FONT_BOLD, { subset: true });
  doc.setTitle(`Factura ${numarFactura(f.id)}`);
  doc.setAuthor(FURNIZOR.nume);
  doc.setCreator('tema-site-rezervari');

  const p = doc.addPage([595.28, 841.89]);
  const W = p.getWidth();
  const M = 48;
  const scrie = (text, x, y, { f: fnt = font, size = 10, color = rgb(0.1, 0.12, 0.13), dreapta = false } = {}) => {
    const t = String(text ?? '');
    const xx = dreapta ? x - fnt.widthOfTextAtSize(t, size) : x;
    p.drawText(t, { x: xx, y, size, font: fnt, color });
  };

  // Antet
  p.drawRectangle({ x: 0, y: 841.89 - 110, width: W, height: 110, color: VERDE });
  scrie('Airport Boutique Residence', M, 790, { f: bold, size: 18, color: rgb(1, 1, 1) });
  scrie('Chișinău · Satul German', M, 772, { size: 10, color: AURIU });
  scrie('FACTURĂ / СЧЁТ', W - M, 790, { f: bold, size: 18, color: rgb(1, 1, 1), dreapta: true });
  scrie(`Nr. ${numarFactura(f.id)}`, W - M, 772, { f: bold, size: 11, color: AURIU, dreapta: true });

  let y = 700;
  scrie('Data / Дата:', M, y, { color: GRI }); scrie(formatData(f.data), M + 120, y, { f: bold });
  scrie('Termen de plată / Оплатить до:', W / 2 + 10, y, { color: GRI }); scrie(formatData(f.scadenta), W - M, y, { f: bold, dreapta: true });

  // Furnizor și client
  y -= 36;
  const col2 = W / 2 + 10;
  scrie('FURNIZOR / ПОСТАВЩИК', M, y, { f: bold, size: 9, color: GRI });
  scrie('CLIENT / КЛИЕНТ', col2, y, { f: bold, size: 9, color: GRI });
  y -= 16;
  const furn = [
    [FURNIZOR.nume, bold], [`IDNO: ${FURNIZOR.idno}`], [FURNIZOR.adresa],
    [`${FURNIZOR.banca}`], [`IBAN: ${FURNIZOR.iban}`], [`Tel.: ${FURNIZOR.telefon}`],
  ];
  const cl = [[f.client_nume, bold], [f.client_telefon ? `Tel.: ${f.client_telefon}` : ''], [`Fișa CRM nr. ${f.client_id}`]];
  for (let i = 0; i < Math.max(furn.length, cl.length); i++) {
    if (furn[i]) scrie(furn[i][0], M, y - i * 14, { f: furn[i][1] || font });
    if (cl[i]) scrie(cl[i][0], col2, y - i * 14, { f: cl[i][1] || font });
  }
  y -= furn.length * 14 + 24;

  // Tabelul cu pozițiile
  const coloane = [
    { ro: 'Nr.', ru: '№', x: M },
    { ro: 'Denumire', ru: 'Наименование', x: M + 30 },
    { ro: 'Cant.', ru: 'Кол-во', x: M + 340, dr: true },
    { ro: 'Preț', ru: 'Цена', x: M + 420, dr: true },
    { ro: 'Sumă', ru: 'Сумма', x: W - M, dr: true },
  ];
  p.drawRectangle({ x: M - 6, y: y - 14, width: W - 2 * M + 12, height: 32, color: rgb(0.95, 0.94, 0.9) });
  for (const c of coloane) {
    scrie(c.ro, c.x, y + 4, { f: bold, size: 9, dreapta: c.dr });
    scrie(c.ru, c.x, y - 8, { size: 8, color: GRI, dreapta: c.dr });
  }
  y -= 34;
  f.pozitii.forEach((poz, i) => {
    const suma = poz.cantitate * poz.pret;
    scrie(String(i + 1), M, y);
    scrie(String(poz.denumire).slice(0, 52), M + 30, y);
    scrie(`${poz.cantitate} ${poz.unitate || ''}`.trim(), M + 340, y, { dreapta: true });
    scrie(bani(poz.pret), M + 420, y, { dreapta: true });
    scrie(bani(suma), W - M, y, { dreapta: true });
    y -= 8;
    p.drawLine({ start: { x: M - 6, y }, end: { x: W - M + 6, y }, thickness: 0.6, color: LINIE });
    y -= 16;
  });

  // Total
  y -= 4;
  scrie('TOTAL DE PLATĂ / ИТОГО К ОПЛАТЕ:', W - M - 130, y + 1, { f: bold, size: 10, dreapta: true });
  scrie(`${bani(f.total)} ${f.moneda}`, W - M, y, { f: bold, size: 13, color: VERDE, dreapta: true });
  y -= 30;
  const achitata = f.status === 'achitata';
  p.drawRectangle({ x: M - 6, y: y - 8, width: 230, height: 26, color: achitata ? rgb(0.86, 0.95, 0.88) : rgb(1, 0.95, 0.86) });
  scrie(achitata ? 'Status: ACHITAT / Оплачено' : 'Status: NEACHITAT / Не оплачен', M + 2, y, { f: bold, size: 10, color: achitata ? rgb(0.1, 0.45, 0.2) : rgb(0.6, 0.35, 0) });

  y -= 44;
  const note = [
    `Vă rugăm să achitați până la ${formatData(f.scadenta)} prin transfer pe IBAN-ul de mai sus`,
    `sau la sosire. În destinația plății indicați numărul ${numarFactura(f.id)}.`,
    `Пожалуйста, оплатите до ${formatData(f.scadenta)} переводом на IBAN выше или при заезде.`,
  ];
  note.forEach((t, i) => scrie(t, M, y - i * 14, { size: 9, color: GRI }));

  // Subsol
  p.drawLine({ start: { x: M, y: 70 }, end: { x: W - M, y: 70 }, thickness: 0.6, color: LINIE });
  scrie('Document de EXEMPLU (tema Vibe-coding school). Rechizitele și prețurile nu sunt reale.', M, 54, { size: 8, color: GRI });
  scrie(`Generat automat din CRM · ${numarFactura(f.id)}`, M, 42, { size: 8, color: GRI });

  return doc.save();
}
