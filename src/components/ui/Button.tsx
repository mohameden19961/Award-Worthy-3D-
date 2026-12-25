import { ArrowRight, type LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { TransitionLink } from '@/components/layout/PageTransition';
import styles from './Button.module.css';

type Variant = 'primary' | 'outline';

interface Common {
  children: ReactNode;
  variant?: Variant;
  size?: 'md' | 'sm';
  icon?: LucideIcon;
  className?: string;
}

const classes = (variant: Variant, size: string, className?: string) =>
  [styles.button, styles[variant], styles[size], className].filter(Boolean).join(' ');

function Inner({ children, icon: Icon = ArrowRight }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <>
      <span className={styles.ball} aria-hidden="true">
        <Icon size={15} strokeWidth={2.2} />
      </span>
      <span className={styles.label}>{children}</span>
    </>
  );
}

/** The ball rolls the length of its track on hover. Buttons are round because they move. */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  className,
  disabled,
  onClick,
  ...rest
}: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  // Kept focusable when unavailable: a button that disables itself would drop the keyboard's place.
  return (
    <button
      type="button"
      className={classes(variant, size, className)}
      aria-disabled={disabled || undefined}
      onClick={(event) => (disabled ? event.preventDefault() : onClick?.(event))}
      {...rest}
    >
      <Inner icon={icon}>{children}</Inner>
    </button>
  );
}

export function ButtonLink({ children, variant = 'primary', size = 'md', icon, className, to }: Common & { to: string }) {
  return (
    <TransitionLink to={to} className={classes(variant, size, className)}>
      <Inner icon={icon}>{children}</Inner>
    </TransitionLink>
  );
}
