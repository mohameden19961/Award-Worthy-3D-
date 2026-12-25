import { Featured } from '@/components/home/Featured';
import { FinalCta } from '@/components/home/FinalCta';
import { Hero } from '@/components/home/Hero';
import { Science } from '@/components/home/Science';
import { Showcase } from '@/components/home/Showcase';

export default function Home() {
  return (
    <>
      <Hero />
      <Showcase />
      <Featured />
      <Science />
      <FinalCta />
    </>
  );
}
