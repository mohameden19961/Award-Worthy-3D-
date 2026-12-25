import { useId, type CSSProperties } from 'react';
import { Tooltip } from './Tooltip';
import styles from './Slider.module.css';

interface Mark {
  value: number;
  label: string;
}

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Visible value, e.g. "9.81 m/s²". Also announced by screen readers. */
  display: string;
  marks?: Mark[];
  hint?: string;
  disabled?: boolean;
}

export function Slider({ label, value, min, max, step, onChange, display, marks, hint, disabled }: Props) {
  const id = useId();
  const fraction = (v: number) => (v - min) / (max - min);
  return (
    <div className={styles.slider} data-disabled={disabled || undefined}>
      <div className={styles.head}>
        <label htmlFor={id}>{label}</label>
        {hint && <Tooltip content={hint} label={`About ${label.toLowerCase()}`} />}
        <output htmlFor={id}>{display}</output>
      </div>
      <div className={styles.track} style={{ '--f': fraction(value) } as CSSProperties}>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={display}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>
      {marks && (
        <div className={styles.marks}>
          {marks.map((m) => (
            <button key={m.label} type="button" disabled={disabled} style={{ left: `${fraction(m.value) * 100}%` }} onClick={() => onChange(m.value)} aria-label={`Set ${label.toLowerCase()} to ${m.label}`}>
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
