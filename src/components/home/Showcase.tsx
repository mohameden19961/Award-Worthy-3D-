import { RotateCcw, Waves } from 'lucide-react';
import { useRef, useState } from 'react';
import { CanvasScene } from '@/components/three/CanvasScene';
import { Button } from '@/components/ui/Button';
import { MassType, ramp } from '@/components/ui/MassType';
import { Segmented } from '@/components/ui/Segmented';
import { ShowcaseScene } from '@/scenes';
import type { ShowcaseHandle } from '@/scenes/ShowcaseScene';
import { asset } from '@/lib/asset';
import styles from './Showcase.module.css';

const WORLDS = [
  { value: 'moon', label: 'Moon', g: 1.62 },
  { value: 'earth', label: 'Earth', g: 9.81 },
  { value: 'jupiter', label: 'Jupiter', g: 24.79 },
  { value: 'none', label: 'Weightless', g: 0 },
] as const;

type World = (typeof WORLDS)[number]['value'];

const profile = ramp(-0.7, 0.8);

export function Showcase() {
  const [world, setWorld] = useState<World>('earth');
  const scene = useRef<ShowcaseHandle>(null);
  const section = useRef<HTMLElement>(null);
  const g = WORLDS.find((w) => w.value === world)!.g;

  return (
    <section id="play" ref={section} className={styles.section} aria-labelledby="play-title">
      <CanvasScene
        className={styles.canvas}
        cursor
        label="Nine spheres of equal size and different materials rest at the bottom of the window. Drag them to throw them, or use the buttons to toss and reset them."
        camera={{ fov: 24, position: [0, 0, 18], near: 1, far: 60 }}
        poster={asset('renders/specimens.webp')}
      >
        <ShowcaseScene gravity={g} section={section} ref={scene} />
      </CanvasScene>
      <div className={styles.copy}>
        <div data-solid-lines="">
          <MassType as="h2" id="play-title" lines={['PICK', 'SOMETHING UP']} label="Pick something up" profile={profile} width={96} reactive={false} className={styles.title} />
        </div>
        <p data-solid="">
          Nine spheres, one size. Tungsten weighs eighty times what cork does, and your hand has a limit. Drag one, then throw it at this
          text. The words are solid.
        </p>
      </div>
      <div className={styles.controls} data-solid="">
        <Segmented legend="Gravity" hideLegend options={WORLDS} value={world} onChange={setWorld} />
        <div className={styles.buttons}>
          <Button size="sm" variant="outline" icon={Waves} onClick={() => scene.current?.toss()}>
            Toss them all
          </Button>
          <Button size="sm" variant="outline" icon={RotateCcw} onClick={() => scene.current?.reset()}>
            Reset
          </Button>
        </div>
      </div>
    </section>
  );
}
