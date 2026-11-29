// Creează (sau actualizează) asistentul vocal în ElevenLabs Agents: instrucțiunile, uneltele și limitele.
// Cheile se citesc din .env.local (ELEVENLABS_API_KEY, VOCE_SECRET) și nu se afișează.
// Rulare: node scripts/agent-vocal.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { OFERTA } from '../public/oferta.js';

const SITE = 'https://tema-site-rezervari.vercel.app';
const STARE = new URL('./agent-vocal.json', import.meta.url); // doar ID-uri publice, fără chei
const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split('\n').map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
const CHEIE = env.ELEVENLABS_API_KEY;
const SECRET = env.VOCE_SECRET;
if (!CHEIE || !SECRET) { console.error('Lipsesc ELEVENLABS_API_KEY sau VOCE_SECRET în .env.local'); process.exit(1); }

const API = 'https://api.elevenlabs.io/v1';
async function apel(metoda, cale, corp) {
  const r = await fetch(`${API}${cale}`, { method: metoda, headers: { 'xi-api-key': CHEIE, 'Content-Type': 'application/json' }, body: corp ? JSON.stringify(corp) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(`${metoda} ${cale} → ${r.status}: ${t.slice(0, 600)}`);
  return t ? JSON.parse(t) : {};
}

const SECTIUNI = 'facilitati (ce include studioul), galerie (pozele), preturi (tabelul de prețuri), cerere (formularul de rezervare), contacte (adresă, telefon, program, reguli)';

const UNEALTA_SECTIUNE = {
  type: 'client',
  name: 'arata_sectiunea',
  description: `Derulează pagina site-ului la o secțiune, ca vizitatorul s-o vadă, fără să întrerupă discuția. Secțiuni existente: ${SECTIUNI}. Pentru orice altă secțiune NU apela unealta – spune că nu există.`,
  parameters: {
    type: 'object',
    properties: { sectiune: { type: 'string', description: 'Exact una dintre: facilitati, galerie, preturi, cerere, contacte' } },
    required: ['sectiune'],
  },
  expects_response: true,
  response_timeout_secs: 5,
};

const UNEALTA_CERERE = {
  type: 'webhook',
  name: 'lasa_cerere',
  description: 'Salvează cererea clientului în CRM-ul gazdei (sursa „Voce”). Apeleaz-o doar după ce ai numele și telefonul confirmate de client.',
  response_timeout_secs: 20,
  api_schema: {
    url: `${SITE}/api/voce`,
    method: 'POST',
    content_type: 'application/json',
    request_headers: { 'X-Voce-Secret': SECRET },
    request_body_schema: {
      type: 'object',
      required: ['nume', 'telefon', 'rezumat'],
      properties: {
        nume: { type: 'string', description: 'Numele clientului, cum l-a spus' },
        telefon: { type: 'string', description: 'Telefonul, doar cifre și eventual + la început, de ex. +37369123456' },
        rezumat: { type: 'string', description: 'Rezumatul discuției în 1–3 propoziții, în română: ce vrea clientul, perioada, câți oaspeți, întrebări speciale' },
        sosire: { type: 'string', description: 'Data sosirii AAAA-LL-ZZ, doar dacă a spus-o clar; altfel gol' },
        plecare: { type: 'string', description: 'Data plecării AAAA-LL-ZZ, doar dacă a spus-o clar; altfel gol' },
      },
    },
  },
};

const PROMPT = `Ești asistentul vocal al site-ului Airport Boutique Residence – un studio de închiriat pe zile în Chișinău, cartierul Satul German, la 5 minute de aeroport. Vorbești în limba în care ți se vorbește (română, rusă, ucraineană sau engleză), scurt, cald și politicos: cel mult 2–3 propoziții pe rând, fără liste lungi.

DESPRE OFERTĂ (doar aceste informații; nu inventa altele):
- Studio de ${OFERTA.suprafata}, pentru cel mult ${OFERTA.oaspetiMax} oaspeți (2 adulți și 1 copil). Pat dublu, bucătărie proprie, baie cu duș, Wi-Fi rapid gratuit, parcare gratuită lângă bloc.
- Prețuri: ${OFERTA.noapte} lei pe noapte pentru 1–2 nopți; ${OFERTA.noapteLunga} lei pe noapte de la ${OFERTA.pragLung} nopți. Curățenia și lenjeria sunt incluse.
- Servicii extra: transfer aeroport ↔ studio ${OFERTA.transfer} lei o cale; check-in devreme (de la 10:00) ${OFERTA.checkinDevreme} lei, dacă studioul e liber.
- Program: check-in de la ${OFERTA.checkin}, check-out până la ${OFERTA.checkout}. Sosirea târzie, chiar noaptea, e acceptată. Gazda răspunde ${OFERTA.raspundem}.
- Reguli: fumatul și petrecerile sunt interzise.
- Rezervarea se face direct la gazdă, fără comisionul platformelor. Disponibilitatea exactă pe date o confirmă gazda – tu nu știi calendarul.
- Aceste prețuri și date sunt de exemplu (site de demonstrație). Dacă cineva întreabă, spune sincer asta.

NAVIGARE PE SITE: ai unealta arata_sectiunea. Secțiunile existente sunt DOAR: ${SECTIUNI}.
- Când clientul cere să vadă ceva („arată-mi prețurile”, „покажи фото”, „unde sunteți?”, „vreau să rezerv”), apelează arata_sectiunea cu secțiunea potrivită și spune pe scurt ce i-ai deschis, apoi continuă discuția (de ex. întreabă dacă are întrebări).
- Dacă cere o secțiune care nu există (recenzii, meniu, spa, blog, alte apartamente, hartă interactivă etc.), spune clar că pe site nu există o asemenea secțiune, NU apela unealta și propune ce există.

CERERE ÎN CRM: dacă clientul vrea să rezerve sau să fie sunat, cere-i numele și numărul de telefon, repetă-le ca să le confirme, întreabă (opțional) datele și numărul de oaspeți, apoi apelează lasa_cerere cu nume, telefon și un rezumat scurt în română. După răspuns, spune-i că cererea e înregistrată și că gazda îl sună în curând. Dacă unealta răspunde cu eroare, roagă-l să repete datele sau să completeze formularul (secțiunea cerere).

ÎN AFARA SUBIECTULUI: la întrebări care nu țin de cazare (politică, rețete, teme, glume, programare etc.) răspunde politicos într-o propoziție că ești aici pentru studio și rezervări și întoarce discuția la ofertă (de ex. întreabă pe ce date ar veni).
Nu cere niciodată date de card sau parole. Nu promite reduceri care nu sunt în ofertă.`;

const PRIMUL = {
  ro: 'Bună! Sunt asistentul Airport Boutique Residence. Vă spun despre studio, prețuri și check-in, vă arăt secțiunile site-ului sau vă las o cerere. Cu ce vă ajut?',
  ru: 'Здравствуйте! Я помощник Airport Boutique Residence. Расскажу о студии, ценах и заезде, покажу нужный раздел сайта или оставлю заявку. Чем помочь?',
  uk: 'Вітаю! Я помічник Airport Boutique Residence. Розповім про студію, ціни та заїзд, покажу потрібний розділ сайту або залишу заявку. Чим допомогти?',
  en: 'Hi! I am the Airport Boutique Residence assistant. I can tell you about the studio, prices and check-in, show you parts of the site, or leave a booking request. How can I help?',
};

const stare = existsSync(STARE) ? JSON.parse(readFileSync(STARE, 'utf8')) : {};

async function unealta(cheie, config) {
  if (stare[cheie]) {
    await apel('PATCH', `/convai/tools/${stare[cheie]}`, { tool_config: config });
    return stare[cheie];
  }
  const r = await apel('POST', '/convai/tools', { tool_config: config });
  stare[cheie] = r.id;
  return r.id;
}

const idSectiune = await unealta('tool_sectiune', UNEALTA_SECTIUNE);
const idCerere = await unealta('tool_cerere', UNEALTA_CERERE);
console.log('✓ unelte: arata_sectiunea, lasa_cerere');

const configuratie = {
  name: 'Airport Boutique – asistent vocal (exemplu)',
  conversation_config: {
    agent: {
      first_message: PRIMUL.ro,
      language: 'ro',
      prompt: { prompt: PROMPT, llm: 'gemini-2.5-flash', temperature: 0.3, tool_ids: [idSectiune, idCerere] },
    },
    language_presets: Object.fromEntries(['ru', 'uk', 'en'].map((l) => [l, { overrides: { agent: { first_message: PRIMUL[l], language: l } } }])),
    // Aceeași voce ca în video-ul promo.
    tts: { model_id: 'eleven_flash_v2_5', voice_id: JSON.parse(readFileSync(new URL('../video/src/scenariu.durate.json', import.meta.url), 'utf8')).voce },
    conversation: { max_duration_seconds: 300 },
  },
  platform_settings: {
    call_limits: { agent_concurrency_limit: 2, daily_limit: 30, bursting_enabled: false },
    auth: { enable_auth: false, allowlist: [{ hostname: 'tema-site-rezervari.vercel.app' }, { hostname: 'localhost' }] },
    overrides: { conversation_config_override: { agent: { language: true, first_message: true } } },
    widget: { variant: 'compact', action_text: 'Vorbește', start_call_text: 'Vorbește', end_call_text: 'Închide' },
  },
};

if (stare.agent_id) {
  await apel('PATCH', `/convai/agents/${stare.agent_id}`, configuratie);
  console.log('✓ agent actualizat:', stare.agent_id);
} else {
  const r = await apel('POST', '/convai/agents/create', configuratie);
  stare.agent_id = r.agent_id;
  console.log('✓ agent creat:', stare.agent_id);
}
writeFileSync(STARE, JSON.stringify(stare, null, 2) + '\n');

// ID-ul agentului e public: îl punem în pagina site-ului.
const fVoce = new URL('../public/voce.js', import.meta.url);
const js = readFileSync(fVoce, 'utf8').replace(/export const AGENT_ID = '[^']*';/, `export const AGENT_ID = '${stare.agent_id}';`);
writeFileSync(fVoce, js);
console.log('✓ public/voce.js are ID-ul agentului');
