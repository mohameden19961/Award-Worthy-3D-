import { motion } from 'framer-motion';
import { ChevronUp, Pause, Play, RotateCcw, Snail, type LucideIcon } from 'lucide-react';
import { useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { TransitionLink } from '@/components/layout/PageTransition';
import { Button } from '@/components/ui/Button';
import { MassType, type MassProfile } from '@/components/ui/MassType';
import { Toggle } from '@/components/ui/Toggle';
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
  /** The same for events the picture already makes obvious. Only screen readers get it. */
  spoken?: string;
  /** Shown in the middle of the stage when there is nothing left to experiment with. */
  empty?: { text: string; action: string; run: () => void } | false;
  paused: boolean;
  /** How slow, e.g. "one fifth", while slow motion is on. */
  slow?: string | false;
  onTogglePause: () => void;
  onReset: () => void;
  actions?: Action[];
  hint: string;
  shortcuts: Array<[keys: string, does: string]>;
  /** The explanation that follows the lab. */
  children: ReactNode;
}

/** The frame shared by the three laboratories: full-viewport stage, one instrument panel. */
export function LabLayout({ id, profile, scene, controls, readouts, status, notice, spoken, empty, paused, slow, onTogglePause, onReset, actions = [], hint, shortcuts, children }: Props) {
  const lab = EXPERIMENTS[id];
  const { search } = useLocation();
  const compact = useIsCompact();
  const [open, setOpen] = useState(false);
  const play = useRef<HTMLButtonElement>(null);
  /** The button goes away with its message, so keyboard focus moves on to the controls. */
  const act = (event: MouseEvent, run: () => void) => {
    run();
    if (event.detail === 0) play.current?.focus({ preventScroll: true });
  };
  const ready = useApp((s) => s.ready);
  const webgl = useApp((s) => s.webgl);
  const keys = useApp((s) => s.shortcuts);
  const setKeys = useApp((s) => s.setShortcuts);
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
              <button ref={play} type="button" className={styles.play} onClick={onTogglePause} aria-label={paused ? 'Resume simulation' : 'Pause simulation'}>
                {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
              </button>
              <button type="button" className={styles.round} onClick={onReset} aria-label="Reset simulation" title="Reset">
                <RotateCcw size={18} />
              </button>
              {actions.map(({ label, icon: Icon, onClick, disabled, pressed }, i) => (
                // Keyed by place: a button that changes its name must not be rebuilt, or it loses the focus.
                <button key={i} type="button" className={styles.round} onClick={disabled ? undefined : onClick} aria-disabled={disabled || undefined} aria-label={label} title={label} aria-pressed={pressed}>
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

        {webgl && empty && (
          <div className={styles.empty}>
            <p>{empty.text}</p>
            <Button size="sm" onClick={(event) => act(event, empty.run)}>
              {empty.action}
            </Button>
          </div>
        )}
        <p className="sr-only" role="status">
          {spoken}
        </p>
        <div className={styles.foot}>
          <div className={styles.notice} role="status">
            {notice && (
              <p key={notice.id}>
                {notice.text}
                {notice.action && (
                  <button type="button" onClick={(event) => act(event, notice.action!.run)}>
                    {notice.action.label}
                  </button>
                )}
              </p>
            )}
          </div>
          {webgl && (paused || slow) && (
            // The panel already announces these. Here they sit where the eyes are.
            <div className={styles.state} aria-hidden="true">
              {paused ? <Pause size={14} fill="currentColor" /> : <Snail size={16} />}
              {paused ? 'Paused' : `Slow motion, ${slow} speed`}
            </div>
          )}
          {webgl && (
            <div className={styles.hint}>
              <p>{hint}</p>
              <TransitionLink to={`${lab.to}${search}#explained`} className="link">
                What is going on here?
              </TransitionLink>
            </div>
          )}
        </div>
      </section>

      <section id="explained" className={`wrap ${styles.explained}`}>
        {children}
        {webgl && (
          <div className={styles.keys}>
            <div className={styles.keysHead}>
              <h2>Keyboard</h2>
              <Toggle label="Single-key shortcuts" checked={keys} onChange={setKeys} />
            </div>
            <dl data-off={!keys || undefined}>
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
