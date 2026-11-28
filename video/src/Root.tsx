import { Composition } from 'remotion';
import { Promo, durataTotala } from './Promo';
import scenariu from './scenariu.json';
import durate from './scenariu.durate.json';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Promo"
        component={Promo}
        fps={30}
        width={1080}
        height={1920}
        durationInFrames={durataTotala(scenariu.scene, durate.durate, 30)}
        defaultProps={{
          scene: scenariu.scene,
          durate: durate.durate as Record<string, number>,
          url: scenariu.url,
          telegram: '@airport_boutique_cereri_bot',
          folderVoce: 'voce',
          muzica: 'muzica/lounge.m4a',
          eticheta: 'Кишинёв · 5 минут до аэропорта',
        }}
      />
    </>
  );
};
