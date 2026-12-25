import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useApp } from '@/store/app';

interface Props {
  bloom?: number;
  threshold?: number;
  vignette?: number;
}

/** Film finish for capable devices. Low-tier devices use the renderer's own tone mapping. */
export function Effects({ bloom = 0.7, threshold = 1, vignette = 0.45 }: Props) {
  const budget = useApp((s) => s.budget);
  if (!budget.post) return null;
  return (
    <EffectComposer multisampling={budget.msaa}>
      <Bloom mipmapBlur intensity={bloom} luminanceThreshold={threshold} luminanceSmoothing={0.3} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.22} darkness={vignette} />
    </EffectComposer>
  );
}
