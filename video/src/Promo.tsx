import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Audio } from '@remotion/media';
import { STIL } from './stil';

export type Scena = { id: string; poza: string; titlu: string; text: string; focus?: number };
export type PromoProps = {
  scene: Scena[];
  durate: Record<string, number>;
  url: string;
  telegram: string;
  folderVoce: string;
  muzica: string;
  eticheta: string;
};

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Cât durează fiecare scenă (în cadre) și unde începe, după lungimea vocii. */
export function planifica(scene: Scena[], durate: Record<string, number>, fps: number) {
  let start = 0;
  return scene.map((s, i) => {
    const voce = durate[s.id] ?? 2.6;
    const ultima = i === scene.length - 1;
    const lungime = Math.round((STIL.pauzaInainte + voce + (ultima ? 2.6 : STIL.pauzaDupa)) * fps);
    const p = { ...s, start, lungime, voceDe: start + Math.round(STIL.pauzaInainte * fps), voceLungime: Math.ceil(voce * fps) };
    start += lungime - (ultima ? 0 : STIL.trecere);
    return p;
  });
}

export const durataTotala = (scene: Scena[], durate: Record<string, number>, fps: number) => {
  const p = planifica(scene, durate, fps);
  const u = p[p.length - 1];
  return u.start + u.lungime;
};

/** Poza orizontală într-un cadru vertical: o plimbăm încet de-a lungul camerei, în jurul punctului `focus` (0–100). */
const Fundal: React.FC<{ poza: string; lungime: number; index: number; focus: number }> = ({ poza, lungime, index, focus }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const inalt = STIL.inaltimeFoto;
  const lat = inalt * 1.5; // pozele sunt 3:2
  const surplus = lat - width;
  const centru = -surplus * (focus / 100);
  const spreDreapta = index % 2 === 0;
  const a = Math.max(-surplus, Math.min(0, centru + (spreDreapta ? 120 : -120)));
  const b = Math.max(-surplus, Math.min(0, centru + (spreDreapta ? -120 : 120)));
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: STIL.verde }}>
      <Img
        src={staticFile(poza)}
        style={{
          position: 'absolute', top: 0, left: 0, height: inalt, width: lat, maxWidth: 'none',
          translate: interpolate(frame, [0, lungime], [`${a}px 0px`, `${b}px 0px`], clamp),
          scale: interpolate(frame, [0, lungime], [1.03, 1.09], clamp),
        }}
      />
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(31,58,61,0.7) 0px, rgba(31,58,61,0) 300px, rgba(31,58,61,0) ${inalt - 380}px, ${STIL.verde} ${inalt}px, ${STIL.verde} 100%)` }} />
    </AbsoluteFill>
  );
};

const Marca: React.FC<{ eticheta: string }> = ({ eticheta }) => (
  <div style={{ position: 'absolute', top: 110, left: 80, right: 80, display: 'flex', alignItems: 'center', gap: 22 }}>
    <svg width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill={STIL.verde} /><path d="M14 34 32 18l18 16v14H38V38H26v10H14z" fill={STIL.auriu} /></svg>
    <div style={{ fontFamily: STIL.fontText, color: STIL.alb, lineHeight: 1.15 }}>
      <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 3 }}>AIRPORT BOUTIQUE RESIDENCE</div>
      <div style={{ fontSize: 30, color: STIL.auriu, fontWeight: 600 }}>{eticheta}</div>
    </div>
  </div>
);

const Titlu: React.FC<{ text: string; mare?: boolean }> = ({ text, mare }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: 'absolute', left: 80, right: 80, bottom: mare ? 790 : 530 }}>
      <div
        style={{
          fontFamily: STIL.fontTitlu, fontWeight: 700, color: STIL.alb, fontSize: mare ? 112 : 100, lineHeight: 1.05,
          textShadow: '0 4px 24px rgba(0,0,0,0.35)',
          opacity: interpolate(frame, [4, 18], [0, 1], clamp),
          translate: interpolate(frame, [4, 22], ['0px 40px', '0px 0px'], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) }),
        }}
      >
        {text}
      </div>
      <div style={{ height: 10, borderRadius: 5, marginTop: 28, backgroundColor: STIL.auriu, width: interpolate(frame, [10, 30], [0, 220], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) }) }} />
    </div>
  );
};

/** Subtitrarea: exact textul pe care îl spune vocea. */
const Subtitrare: React.FC<{ text: string; de: number }> = ({ text, de }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: 'absolute', left: 80, right: 80, bottom: 250, padding: '34px 40px', borderRadius: 28,
        backgroundColor: STIL.verdeTransparent, border: '2px solid rgba(233,196,106,0.45)',
        fontFamily: STIL.fontText, fontWeight: 600, fontSize: 54, lineHeight: 1.25, color: STIL.alb,
        opacity: interpolate(frame, [de - 6, de + 4], [0, 1], clamp),
        translate: interpolate(frame, [de - 6, de + 8], ['0px 30px', '0px 0px'], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) }),
      }}
    >
      {text}
    </div>
  );
};

const Indemn: React.FC<{ url: string; telegram: string }> = ({ url, telegram }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ position: 'absolute', left: 80, right: 80, bottom: 530, display: 'flex', flexDirection: 'column', gap: 26, alignItems: 'flex-start' }}>
      <div
        style={{
          fontFamily: STIL.fontText, fontWeight: 700, fontSize: 52, color: STIL.verde, backgroundColor: STIL.auriu,
          padding: '22px 36px', borderRadius: 999,
          scale: interpolate(frame, [0.6 * fps, 1.1 * fps], [0.6, 1], { ...clamp, easing: Easing.spring({ damping: 12 }), output: 'perceptual-scale' }),
          opacity: interpolate(frame, [0.6 * fps, 0.9 * fps], [0, 1], clamp),
        }}
      >
        {url}
      </div>
      <div style={{ fontFamily: STIL.fontText, fontWeight: 600, fontSize: 44, color: STIL.alb, opacity: interpolate(frame, [1.2 * fps, 1.6 * fps], [0, 1], clamp) }}>
        Telegram: {telegram}
      </div>
    </div>
  );
};

const Progres: React.FC<{ index: number; total: number }> = ({ index, total }) => (
  <div style={{ position: 'absolute', left: 80, right: 80, bottom: 150, display: 'flex', gap: 10 }}>
    {Array.from({ length: total }, (_, i) => (
      <div key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i <= index ? STIL.auriu : 'rgba(255,255,255,0.3)' }} />
    ))}
  </div>
);

const ScenaVideo: React.FC<{ s: ReturnType<typeof planifica>[number]; index: number; total: number; p: PromoProps }> = ({ s, index, total, p }) => {
  const frame = useCurrentFrame();
  const ultima = index === total - 1;
  const deVoce = s.voceDe - s.start;
  return (
    <AbsoluteFill style={{ opacity: index === 0 ? 1 : interpolate(frame, [0, STIL.trecere], [0, 1], clamp) }}>
      <Fundal poza={s.poza} lungime={s.lungime} index={index} focus={s.focus ?? 50} />
      {ultima ? <AbsoluteFill style={{ backgroundColor: 'rgba(31,58,61,0.5)' }} /> : null}
      <Marca eticheta={p.eticheta} />
      <Titlu text={s.titlu} mare={ultima} />
      {ultima ? <Indemn url={p.url} telegram={p.telegram} /> : null}
      <Subtitrare text={s.text} de={deVoce} />
      <Progres index={index} total={total} />
      <Sequence from={deVoce} durationInFrames={s.voceLungime + 15} name={`Voce: ${s.id}`}>
        <Audio src={staticFile(`${p.folderVoce}/${s.id}.mp3`)} />
      </Sequence>
    </AbsoluteFill>
  );
};

export const Promo: React.FC<PromoProps> = (p) => {
  const { fps, durationInFrames } = useVideoConfig();
  const plan = planifica(p.scene, p.durate, fps);
  const ferestre = plan.map((s) => [s.voceDe, s.voceDe + s.voceLungime] as const);
  return (
    <AbsoluteFill style={{ backgroundColor: STIL.verde }}>
      {plan.map((s, i) => (
        <Sequence key={s.id} from={s.start} durationInFrames={s.lungime} name={`Scena: ${s.id}`}>
          <ScenaVideo s={s} index={i} total={plan.length} p={p} />
        </Sequence>
      ))}
      <Audio
        src={staticFile(p.muzica)}
        volume={(f) => {
          // Sub voce muzica scade lin; la final se stinge.
          const subVoce = ferestre.some(([a, b]) => f >= a - 6 && f <= b + 6);
          const aproape = ferestre.reduce((m, [a, b]) => Math.min(m, f < a ? a - f : f > b ? f - b : 0), 999);
          const k = subVoce ? 1 : Math.min(1, (aproape - 6) / 12);
          const nivel = STIL.muzicaSubVoce + (STIL.muzicaVolum - STIL.muzicaSubVoce) * Math.max(0, k);
          const final = interpolate(f, [durationInFrames - 1.5 * fps, durationInFrames - 1], [1, 0], clamp);
          const inceput = interpolate(f, [0, 0.5 * fps], [0, 1], clamp);
          return nivel * final * inceput;
        }}
      />
    </AbsoluteFill>
  );
};
