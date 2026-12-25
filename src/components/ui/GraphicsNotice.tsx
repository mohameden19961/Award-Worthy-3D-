import { X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/store/app';
import styles from './GraphicsNotice.module.css';

/** Shown once per visit when the browser cannot draw 3D. The scenes fall back to stills. */
export function GraphicsNotice() {
  const webgl = useApp((s) => s.webgl);
  const [open, setOpen] = useState(true);
  if (webgl || !open) return null;
  return (
    <aside className={styles.bar} aria-label="Graphics notice">
      <p>
        <strong>3D graphics are off in this browser,</strong> so you are seeing still pictures. Turning on hardware acceleration, or using a current browser, brings the labs to life.
      </p>
      <button type="button" onClick={() => setOpen(false)} aria-label="Dismiss">
        <X size={18} />
      </button>
    </aside>
  );
}
