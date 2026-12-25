import { motion } from 'framer-motion';
import { useId } from 'react';
import styles from './Segmented.module.css';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  legend: string;
  hideLegend?: boolean;
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  /** Lay options out in a grid with this many columns instead of a single row. */
  columns?: number;
}

/** Native radio buttons, so arrow keys work without extra code. */
export function Segmented<T extends string>({ legend, hideLegend, options, value, onChange, columns }: Props<T>) {
  const id = useId();
  return (
    <fieldset className={styles.group}>
      <legend className={hideLegend ? 'sr-only' : styles.legend}>{legend}</legend>
      <div className={styles.options} style={columns ? { display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)` } : undefined}>
        {options.map((o) => (
          <label key={o.value} className={styles.option} data-active={o.value === value}>
            <input type="radio" name={id} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.value === value && <motion.span layoutId={id} className={styles.pill} transition={{ type: 'spring', stiffness: 380, damping: 30 }} />}
            <span className={styles.text}>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
