// Vocea video-ului, prin ElevenLabs: câte un fișier mp3 pe scenă, exact textul de pe ecran.
// Cheia se citește din ../.env.local (ELEVENLABS_API_KEY) și nu se afișează.
// Rulare: node scripts/voce.mjs [src/scenariu.json] [voice_id]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const SCENARIU = process.argv[2] || 'src/scenariu.json';
const env = readFileSync(new URL('../../.env.local', import.meta.url), 'utf8');
const CHEIE = (env.match(/^ELEVENLABS_API_KEY=(.*)$/m)?.[1] || '').trim();
if (!CHEIE) { console.error('Lipsește ELEVENLABS_API_KEY în .env.local'); process.exit(1); }

const API = 'https://api.elevenlabs.io/v1';
const antet = { 'xi-api-key': CHEIE, 'Content-Type': 'application/json' };

async function alegeVocea() {
  if (process.argv[3]) return process.argv[3];
  const r = await fetch(`${API}/voices`, { headers: antet });
  if (!r.ok) throw new Error(`voices ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const { voices } = await r.json();
  // O voce feminină caldă din cele gata făcute (premade), care merge pe planul gratuit.
  const pref = ['Sarah', 'Alice', 'Matilda', 'Jessica', 'Laura', 'Lily'];
  for (const n of pref) {
    const v = voices.find((x) => x.name?.startsWith(n) && x.category === 'premade');
    if (v) return v.voice_id;
  }
  return voices.find((x) => x.labels?.gender === 'female')?.voice_id || voices[0].voice_id;
}

const s = JSON.parse(readFileSync(SCENARIU, 'utf8'));
const voce = await alegeVocea();
const dir = path.join('public', s.folderVoce || 'voce');
mkdirSync(dir, { recursive: true });
const durate = {};
let anterior = '';
for (const sc of s.scene) {
  const fisier = path.join(dir, `${sc.id}.mp3`);
  const r = await fetch(`${API}/text-to-speech/${voce}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST', headers: antet,
    body: JSON.stringify({
      text: sc.text, model_id: 'eleven_multilingual_v2', language_code: s.limba,
      previous_text: anterior || undefined,
      voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: 0.95 },
    }),
  });
  if (!r.ok) throw new Error(`TTS ${sc.id} ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const d = await r.json();
  writeFileSync(fisier, Buffer.from(d.audio_base64, 'base64'));
  const sfarsit = d.alignment?.character_end_times_seconds?.at(-1) ?? 3;
  durate[sc.id] = Math.round(sfarsit * 100) / 100;
  anterior = sc.text;
  console.log(`✓ ${sc.id}: ${durate[sc.id]} s`);
}
const fDurate = path.join(path.dirname(SCENARIU), `${path.basename(SCENARIU, '.json')}.durate.json`);
writeFileSync(fDurate, JSON.stringify({ voce, durate }, null, 2));
console.log(`Duratele: ${fDurate}${existsSync(fDurate) ? '' : ''}`);
