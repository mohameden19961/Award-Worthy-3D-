import { motion, useScroll, useTransform } from 'framer-motion';
import { useRef } from 'react';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { asset } from '@/lib/asset';
import styles from './Still.module.css';

interface Props {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  /** How far the picture slides inside its frame, as a share of its height. */
  drift?: number;
  position?: string;
  eager?: boolean;
}

/** A photograph from one of the labs. It moves a little slower than the page, so its frame reads as a window. */
export function Still({ src, alt, width, height, className = '', drift = 0.12, position = '50% 50%', eager = false }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: frame, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [`${-drift * 50}%`, `${drift * 50}%`]);
  return (
    <div ref={frame} className={`${styles.frame} ${className}`}>
      <motion.img
        src={asset(`renders/${src}`)}
        alt={alt}
        width={width}
        height={height}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        style={{ y: reduced ? 0 : y, scale: reduced ? 1 : 1 + drift, objectPosition: position }}
      />
    </div>
  );
}
