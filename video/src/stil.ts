// Stilul „Airport Boutique”: culorile site-ului, două fonturi, tempo calm.
import { loadFont as incarcaTitlu } from '@remotion/google-fonts/PlayfairDisplay';
import { loadFont as incarcaText } from '@remotion/google-fonts/Inter';

const titlu = incarcaTitlu('normal', { weights: ['600', '700'], subsets: ['latin', 'latin-ext', 'cyrillic'] });
const text = incarcaText('normal', { weights: ['400', '600', '700'], subsets: ['latin', 'latin-ext', 'cyrillic'] });

export const STIL = {
  verde: '#1f3a3d',
  verdeTransparent: 'rgba(31, 58, 61, 0.86)',
  auriu: '#e9c46a',
  crem: '#f7f4ee',
  alb: '#ffffff',
  fontTitlu: titlu.fontFamily,
  fontText: text.fontFamily,
  fps: 30,
  latime: 1080,
  // Poza ocupă partea de sus; textul stă dedesubt, pe verde, ca să nu acopere camera.
  inaltimeFoto: 1320,
  inaltime: 1920,
  // Ritmul: vocea începe la 0,35 s în scenă; după ea mai stăm 0,9 s; trecerea între scene durează 10 cadre.
  pauzaInainte: 0.35,
  pauzaDupa: 0.9,
  trecere: 10,
  // Muzica: mai încet sub voce, ca vorbirea să se audă clar.
  muzicaVolum: 0.3,
  muzicaSubVoce: 0.09,
};
