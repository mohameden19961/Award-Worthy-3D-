import styles from './Toggle.module.css';

interface Props {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Toggle({ label, checked, onChange }: Props) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={styles.toggle} onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <span className={styles.rail} aria-hidden="true">
        <span className={styles.ball} />
      </span>
    </button>
  );
}
