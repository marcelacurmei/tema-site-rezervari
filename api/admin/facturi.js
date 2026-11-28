// GET   /api/admin/facturi?client_id=7     – facturile clientului, cu link temporar la PDF
// POST  /api/admin/facturi { client_id, pozitii? } – factură nouă din fișă (butonul „Emite factura”)
// PATCH /api/admin/facturi { id, status: 'achitata' } – achitată → fișa trece pe „Achitat”
// PATCH /api/admin/facturi { id, retrimite: true }    – trimite PDF-ul din nou pe Telegram
import { cereAdmin, corp, metodaNepermisa } from '../../lib/raspuns.js';
import { emiteFactura, facturileClientului, marcheazaAchitata, pozitiiImplicite, retrimite } from '../../lib/facturi.js';
import { unClient } from '../../lib/crm.js';

const idBun = (x) => Number.isInteger(Number(x)) && Number(x) > 0;

export default async function handler(req, res) {
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) return metodaNepermisa(res, ['GET', 'POST', 'PATCH']);
  try {
    if (!(await cereAdmin(req, res))) return;

    if (req.method === 'GET') {
      const clientId = req.query?.client_id;
      if (!idBun(clientId)) return res.status(400).json({ ok: false, eroare: 'Lipsește client_id' });
      const client = await unClient(Number(clientId));
      if (!client) return res.status(404).json({ ok: false, eroare: 'Clientul nu există' });
      return res.status(200).json({ ok: true, facturi: await facturileClientului(client.id), pozitii_propuse: await pozitiiImplicite(client) });
    }

    const d = corp(req);
    if (req.method === 'POST') {
      if (!idBun(d.client_id)) return res.status(400).json({ ok: false, eroare: 'Lipsește client_id' });
      try {
        const { factura } = await emiteFactura(Number(d.client_id), { motiv: 'buton', pozitii: d.pozitii });
        return res.status(201).json({ ok: true, factura });
      } catch (e) {
        if (e.cod === 404) return res.status(404).json({ ok: false, eroare: e.message });
        if (/poziți|Cantitate|Preț|denumire/.test(e.message)) return res.status(400).json({ ok: false, eroare: e.message });
        throw e;
      }
    }

    if (!idBun(d.id)) return res.status(400).json({ ok: false, eroare: 'Date greșite' });
    if (d.status === 'achitata') {
      const r = await marcheazaAchitata(Number(d.id));
      if (!r) return res.status(404).json({ ok: false, eroare: 'Factura nu există' });
      return res.status(200).json({ ok: true, ...r });
    }
    if (d.retrimite) {
      const f = await retrimite(Number(d.id));
      if (!f) return res.status(404).json({ ok: false, eroare: 'Factura nu există' });
      return res.status(200).json({ ok: true, factura: f });
    }
    return res.status(400).json({ ok: false, eroare: 'Date greșite' });
  } catch (e) {
    console.error('Facturi – eroare:', e.message);
    const lipsa = /facturi/.test(e.message) && /does not exist|42P01|PGRST20/.test(e.message);
    return res.status(500).json({ ok: false, eroare: lipsa ? 'Lipsește tabelul facturi. Rulați supabase/tema3.sql în Supabase.' : `Eroare: ${e.message.slice(0, 160)}` });
  }
}
