// Oferta DE EXEMPLU (tema 3): prețuri, program, servicii. Nu sunt prețurile reale ale apartamentului.
// Același fișier îl folosesc site-ul (secțiunea „Prețuri”), facturile și instrucțiunile agentului vocal.

export const OFERTA = {
  moneda: 'MDL',
  noapte: 1500,          // 1–2 nopți
  noapteLunga: 1300,     // de la 3 nopți
  pragLung: 3,
  transfer: 250,         // transfer de la / la aeroport, o cale
  checkinDevreme: 300,   // intrare de la 10:00, dacă studioul e liber
  checkin: '14:00',
  checkout: '12:00',
  oaspetiMax: 3,
  suprafata: '29 m²',
  adresa: 'str. Europa 7, Satul German, Chișinău (adresă de exemplu)',
  telefon: '+373 60 000 000 (număr de exemplu)',
  raspundem: 'zilnic, 08:00–22:00',
};

/** Prețul pe noapte pentru un sejur de `nopti` nopți. */
export function pretNoapte(nopti) {
  return nopti >= OFERTA.pragLung ? OFERTA.noapteLunga : OFERTA.noapte;
}

export const formatLei = (suma) => `${Number(suma).toLocaleString('ro-RO', { maximumFractionDigits: 2 }).replace(/\./g, ' ')} lei`;
