import { motion } from 'framer-motion';
import { ChevronUp, Pause, Play, RotateCcw, type LucideIcon } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { TransitionLink } from '@/components/layout/PageTransition';
import { MassType, type MassProfile } from '@/components/ui/MassType';
import { EXPERIMENTS, type ExperimentId } from '@/data/experiments';
import { useApp } from '@/store/app';
import { useIsCompact } from '@/hooks/useMediaQuery';
import type { Notice } from '@/hooks/useNotice';
import styles from './LabLayout.module.css';

interface Action {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  /** Toggle state, when the action is one. */
  pressed?: boolean;
}

interface Props {
  id: ExperimentId;
  profile: MassProfile;
  scene: ReactNode;
  /** Everything below the transport row. */
  controls: ReactNode;
  /** Live numbers. Sits under the title on wide screens. */
  readouts?: ReactNode;
  status: string;
  /** Something that just happened and may need an explanation or an undo. */
  notice?: Notice | null;
  paused: boolean;
  onTogglePause: () => void;
  onReset: () => void;
  actions?: Action[];
  hint: string;
  shortcuts: Array<[keys: string, does: string]>;
  /** The explanation that follows the lab. */
  children: ReactNode;
}

/** The frame shared by the three laboratories: full-viewport stage, one instrument panel. */
export function LabLayout({ id, profile, scene, controls, readouts, status, notice, paused, onTogglePause, onReset, actions = [], hint, shortcuts, children }: Props) {
  const lab = EXPERIMENTS[id];
  const { search } = useLocation();
  const compact = useIsCompact();
  const [open, setOpen] = useState(false);
  const ready = useApp((s) => s.ready);
  const webgl = useApp((s) => s.webgl);
  const expanded = !compact || open;

  return (
    <div style={{ '--lab-accent': lab.accent } as CSSProperties}>
      <section className={styles.stage} aria-label={`${lab.title} laboratory`}>
        <div className={styles.scene}>{scene}</div>

        <div className={styles.heading}>
          <MassType as="h1" lines={compact ? [lab.title.toUpperCase()] : lab.lines} label={lab.title} profile={profile} accrete width={98} weight={660} range={26} />
          {webgl && readouts && <div className={styles.readouts}>{readouts}</div>}
        </div>

        {webgl ? (
          <motion.aside
            className={styles.panel}
            data-open={expanded}
            aria-label="Controls"
            initial={{ opacity: 0, y: -24 }}
            animate={ready ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.7, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className={styles.transport}>
              <button type="button" className={styles.play} onClick={onTogglePause} aria-label={paused ? 'Resume simulation' : 'Pause simulation'}>
                {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
              </button>
              <button type="button" className={styles.round} onClick={onReset} aria-label="Reset simulation" title="Reset">
                <RotateCcw size={18} />
              </button>
              {actions.map(({ label, icon: Icon, onClick, disabled, pressed }) => (
                <button key={label} type="button" className={styles.round} onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={pressed}>
                  <Icon size={18} />
                </button>
              ))}
              <p className={styles.status} role="status">
                <strong>{paused ? 'Paused' : 'Running'}</strong>
                <span>{status}</span>
              </p>
              {compact && (
                <button type="button" className={styles.expand} aria-expanded={open} aria-controls="lab-controls" onClick={() => setOpen((v) => !v)} aria-label={open ? 'Hide controls' : 'Show all controls'}>
                  <ChevronUp size={20} />
                </button>
              )}
            </div>
            <div id="lab-controls" className={styles.controls} hidden={!expanded}>
              {controls}
            </div>
          </motion.aside>
        ) : (
          <aside className={styles.offline} aria-label="Controls">
            <h2>This lab needs 3D graphics</h2>
            <p>The experiment runs in WebGL 2, which is switched off here. In most browsers it returns with the setting called hardware acceleration.</p>
            <TransitionLink to={`${lab.to}${search}#explained`} className="link">
              Read how it works instead
            </TransitionLink>
          </aside>
        )}

        <div className={styles.notice} role="status">
          {notice && (
            <p key={notice.id}>
              {notice.text}
              {notice.action && (
                <button type="button" onClick={notice.action.run}>
                  {notice.action.label}
                </button>
              )}
            </p>
          )}
        </div>

        {webgl && (
          <div className={styles.hint}>
            <p>{hint}</p>
            <TransitionLink to={`${lab.to}${search}#explained`} className="link">
              What is going on here?
            </TransitionLink>
          </div>
        )}
      </section>

      <section id="explained" className={`wrap ${styles.explained}`}>
        {children}
        {webgl && (
          <div className={styles.keys}>
            <h2>Keyboard</h2>
            <dl>
              {shortcuts.map(([keys, does]) => (
                <div key={keys}>
                  <dt>
                    {keys.split(' ').map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </dt>
                  <dd>{does}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>
      <NextLab id={id} />
    </div>
  );
}

const ORDER: ExperimentId[] = ['gravity', 'collision', 'orbits'];

function NextLab({ id }: { id: ExperimentId }) {
  const next = EXPERIMENTS[ORDER[(ORDER.indexOf(id) + 1) % ORDER.length]];
  return (
    <TransitionLink to={next.to} className={styles.next} style={{ '--next': next.accent } as CSSProperties}>
      <span className="wrap">
        <span className={styles.nextQuestion}>{next.question}</span>
        <MassType as="div" lines={[next.title.toUpperCase()]} fit />
        <span className={styles.nextBall} aria-hidden="true" />
      </span>
    </TransitionLink>
  );
}

/** A labelled live number. Values are written by the caller as plain text. */
export function Readout({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className={styles.readout}>
      <dt>{label}</dt>
      <dd>
        {value}
        {unit && <span>{unit}</span>}
      </dd>
    </div>
  );
}

/** Explanation block: a statement, then the reasoning. */
export function Explain({ title, children, figure }: { title: string; children: ReactNode; figure?: ReactNode }) {
  return (
    <div className={styles.explain}>
      <h2>{title}</h2>
      <div className="prose">{children}</div>
      {figure && <div className={styles.explainFigure}>{figure}</div>}
    </div>
  );
}
