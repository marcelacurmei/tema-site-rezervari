// Asistentul vocal (ElevenLabs Agents) pe site: butonul „Vorbește” și navigarea între secțiuni.
// ID-ul agentului e public (nu e o cheie); cheia ElevenLabs stă doar pe server / în .env.local.
export const AGENT_ID = 'agent_2401m8kfx8p4en3aftjpp9akth1m';

// Secțiunile pe care agentul le poate arăta. Altele nu există – agentul spune asta și nu deschide nimic.
export const SECTIUNI = {
  facilitati: 'Facilități',
  galerie: 'Galerie (poze)',
  preturi: 'Prețuri',
  cerere: 'Formularul de rezervare',
  contacte: 'Contacte și reguli',
};

const TEXT_BUTON = { ro: 'Vorbește', ru: 'Поговорить', uk: 'Поговорити', en: 'Talk' };

/** Derulează la secțiune și o evidențiază. Întoarce textul pe care îl primește agentul. */
export function aratSectiunea(cheie) {
  const k = String(cheie || '').toLowerCase().trim();
  const nod = SECTIUNI[k] ? document.getElementById(k) : null;
  if (!nod) {
    return `Secțiunea „${cheie}” nu există pe site. Spune-i clientului că nu există și NU deschide nimic. Secțiuni existente: ${Object.keys(SECTIUNI).join(', ')}.`;
  }
  nod.scrollIntoView({ behavior: 'smooth', block: 'start' });
  nod.classList.add('aratata');
  setTimeout(() => nod.classList.remove('aratata'), 2500);
  history.replaceState(null, '', `#${k}`);
  return `Am deschis secțiunea „${SECTIUNI[k]}”. Clientul o vede acum pe ecran. Continuă discuția.`;
}

function limbaSite() {
  const l = document.documentElement.lang || 'ro';
  return TEXT_BUTON[l] ? l : 'ro';
}

function porneste() {
  if (!AGENT_ID) return;
  const w = document.createElement('elevenlabs-convai');
  w.setAttribute('agent-id', AGENT_ID);
  w.setAttribute('variant', 'compact');
  const aplica = () => {
    const l = limbaSite();
    w.setAttribute('action-text', TEXT_BUTON[l]);
    w.setAttribute('start-call-text', TEXT_BUTON[l]);
    w.setAttribute('override-language', l === 'uk' ? 'uk' : l);
  };
  aplica();
  document.addEventListener('limba', aplica);
  w.addEventListener('elevenlabs-convai:call', (ev) => {
    ev.detail.config.clientTools = {
      arata_sectiunea: ({ sectiune }) => aratSectiunea(sectiune),
    };
  });
  document.body.append(w);
  const s = document.createElement('script');
  s.src = 'https://unpkg.com/@elevenlabs/convai-widget-embed@0.25.2/dist/index.js';
  s.async = true;
  document.body.append(s);
  const aviz = document.getElementById('voce');
  if (aviz) aviz.hidden = false;
}

porneste();
