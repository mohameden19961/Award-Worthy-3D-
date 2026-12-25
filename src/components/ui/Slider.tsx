import { useId, type CSSProperties, type KeyboardEvent } from 'react';
import { clamp, keyStep, snap } from '@/lib/math';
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

const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };

/**
 * A native range input. Dragging reaches every step. Arrow keys move a hundredth of the range,
 * because crossing 30 m/s² one hundredth at a time would take three thousand presses; Shift gives
 * back the fine step.
 */
export function Slider({ label, value, min, max, step, onChange, display, marks, hint, disabled }: Props) {
  const id = useId();
  const fraction = (v: number) => (v - min) / (max - min);
  const onKeyDown = (event: KeyboardEvent) => {
    const direction = ARROWS[event.key];
    if (!direction || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    onChange(clamp(snap(value + direction * (event.shiftKey ? step : keyStep(min, max, step)), step), min, max));
  };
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
          onKeyDown={onKeyDown}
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
