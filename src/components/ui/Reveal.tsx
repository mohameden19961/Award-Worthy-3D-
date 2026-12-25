import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { useReducedMotion } from '@/hooks/useMediaQuery';

interface Props {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: 'div' | 'li' | 'figure';
}

/** Content settles into place once, when it first scrolls into view. */
export function Reveal({ children, delay = 0, className, as = 'div' }: Props) {
  const reduced = useReducedMotion();
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial={reduced ? false : { opacity: 0, y: -28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </Tag>
  );
}
