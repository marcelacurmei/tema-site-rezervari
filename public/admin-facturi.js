// Facturile din fișa clientului: lista, „Emite factura”, deschiderea PDF-ului, „Marchează achitată”.
import { formatData, formatOra } from '/comun.js';
import { OFERTA } from '/oferta.js';
import { api, el } from '/admin-baza.js';

const bani = (x, m) => `${Number(x).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${m}`;

function randPozitie(p = { denumire: '', cantitate: 1, unitate: '', pret: 0 }) {
  const r = el('div', { className: 'poz' },
    el('input', { className: 'poz__den', value: p.denumire, placeholder: 'Denumire', maxLength: 120, ariaLabel: 'Denumire' }),
    el('input', { className: 'poz__cant', type: 'number', min: 1, max: 365, step: 1, value: p.cantitate, ariaLabel: 'Cantitate' }),
    el('input', { className: 'poz__pret', type: 'number', min: 0, step: 50, value: p.pret, ariaLabel: 'Preț' }),
    el('button', { type: 'button', className: 'buton-mic buton-mic--contur poz__sterge', textContent: '✕', title: 'Scoate poziția' }));
  r.dataset.unitate = p.unitate || '';
  r.querySelector('.poz__sterge').addEventListener('click', () => r.remove());
  return r;
}

export function sectiuneFacturi(client, laSchimbare) {
  const lista = el('ul', { className: 'facturi', id: 'facturi-lista' }, el('li', { className: 'nota nota--mica', textContent: 'Se încarcă facturile…' }));
  const mesaj = el('p', { className: 'nota nota--mica', role: 'status' });
  const pozitii = el('div', { className: 'pozitii' });
  const total = el('p', { className: 'poz-total' });
  const calc = () => {
    const t = [...pozitii.children].reduce((s, r) => s + Number(r.querySelector('.poz__cant').value || 0) * Number(r.querySelector('.poz__pret').value || 0), 0);
    total.textContent = `Total: ${bani(t, OFERTA.moneda)}`;
  };
  pozitii.addEventListener('input', calc);

  const adaugaTransfer = el('button', { type: 'button', className: 'buton-mic buton-mic--contur', textContent: '+ Transfer aeroport' });
  adaugaTransfer.addEventListener('click', () => { pozitii.append(randPozitie({ denumire: 'Transfer aeroport', cantitate: 1, unitate: '', pret: OFERTA.transfer })); calc(); });
  const adaugaAlta = el('button', { type: 'button', className: 'buton-mic buton-mic--contur', textContent: '+ Altă poziție' });
  adaugaAlta.addEventListener('click', () => { pozitii.append(randPozitie()); calc(); });

  const emite = el('button', { type: 'button', className: 'buton-mic', id: 'emite-factura', textContent: '🧾 Emite factura' });
  const formular = el('div', { className: 'factura-noua', hidden: true },
    el('p', { className: 'nota nota--mica', textContent: 'Verificați pozițiile (denumire · cantitate · preț în lei). Factura primește singură numărul următor și pleacă pe Telegram.' }),
    pozitii, el('div', { className: 'butoane-rand' }, adaugaTransfer, adaugaAlta), total,
    el('div', { className: 'butoane-rand' }, emite));
  const deschide = el('button', { type: 'button', className: 'buton-mic', id: 'factura-noua', textContent: '🧾 Emite factura' });
  deschide.addEventListener('click', () => { formular.hidden = false; deschide.hidden = true; calc(); });

  emite.addEventListener('click', async () => {
    const poz = [...pozitii.children].map((r) => ({
      denumire: r.querySelector('.poz__den').value, cantitate: Number(r.querySelector('.poz__cant').value),
      pret: Number(r.querySelector('.poz__pret').value), unitate: r.dataset.unitate,
    }));
    emite.disabled = true; mesaj.textContent = 'Se face factura…';
    try {
      const d = await api('/api/admin/facturi', { method: 'POST', body: JSON.stringify({ client_id: client.id, pozitii: poz }) });
      mesaj.textContent = d.factura.trimisa_catre ? `✅ Factura e gata și a plecat: ${d.factura.trimisa_catre}.` : '✅ Factura e gata (pe Telegram nu a plecat – vedeți setările botului).';
      formular.hidden = true; deschide.hidden = false;
      await incarcaLista();
    } catch (e) {
      if (e.message !== 'neautorizat') mesaj.textContent = `❌ ${e.message}`;
    } finally { emite.disabled = false; }
  });

  async function actiune(f, corp, text) {
    mesaj.textContent = text;
    try {
      const d = await api('/api/admin/facturi', { method: 'PATCH', body: JSON.stringify({ id: f.id, ...corp }) });
      if (corp.status) { mesaj.textContent = `✅ ${f.numar} e achitată. Fișa a trecut pe „${d.client?.etapa === 'achitat' ? 'Achitat' : d.client?.etapa}”.`; await laSchimbare(); return; }
      mesaj.textContent = `✅ Trimisă din nou: ${d.factura.trimisa_catre}.`;
      await incarcaLista();
    } catch (e) {
      if (e.message !== 'neautorizat') mesaj.textContent = `❌ ${e.message}`;
    }
  }

  function rand(f) {
    const achitata = f.status === 'achitata';
    const butoane = el('span', { className: 'factura__butoane' },
      f.link ? el('a', { className: 'buton-mic buton-mic--contur', href: f.link, target: '_blank', rel: 'noopener', textContent: '📄 Deschide PDF' }) : null);
    if (!achitata) {
      const b = el('button', { type: 'button', className: 'buton-mic', textContent: '✔ Marchează achitată' });
      b.addEventListener('click', () => actiune(f, { status: 'achitata' }, 'Se marchează…'));
      butoane.append(b);
    }
    const r = el('button', { type: 'button', className: 'buton-mic buton-mic--contur', textContent: '↗ Retrimite' });
    r.addEventListener('click', () => actiune(f, { retrimite: true }, 'Se trimite…'));
    butoane.append(r);
    return el('li', { className: 'factura', dataset: { status: f.status } },
      el('span', { className: 'factura__sus' },
        el('b', { textContent: f.numar }),
        el('span', { className: 'insigna-status', dataset: { status: f.status }, textContent: achitata ? 'Achitat' : 'Neachitat' }),
        f.motiv === 'auto' ? el('span', { className: 'insigna-auto', textContent: 'automată' }) : null),
      el('span', { className: 'nota nota--mica', textContent: `${formatData(f.data)} · ${bani(f.total, f.moneda)} · plată până la ${formatData(f.scadenta)}` }),
      el('span', { className: 'nota nota--mica', textContent: f.trimisa_la ? `Trimisă: ${f.trimisa_catre}, ${formatOra(f.trimisa_la)}` : 'Netrimisă' }),
      butoane);
  }

  async function incarcaLista() {
    try {
      const d = await api(`/api/admin/facturi?client_id=${client.id}`);
      lista.replaceChildren(...(d.facturi.length ? d.facturi.map(rand) : [el('li', { className: 'nota nota--mica', textContent: 'Încă nu are facturi.' })]));
      if (!pozitii.children.length) pozitii.append(...d.pozitii_propuse.map(randPozitie));
      calc();
    } catch (e) {
      if (e.message !== 'neautorizat') lista.replaceChildren(el('li', { className: 'eroare', textContent: `Facturile nu s-au încărcat: ${e.message}` }));
    }
  }
  incarcaLista();

  return el('section', { className: 'fisa-facturi' }, el('h3', { textContent: 'Facturi' }), lista, deschide, formular, mesaj);
}
