import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CanvasScene } from '@/components/three/CanvasScene';
import { Button } from '@/components/ui/Button';
import { MassType, ramp } from '@/components/ui/MassType';
import { Toggle } from '@/components/ui/Toggle';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { asset } from '@/lib/asset';
import { EMPTY_DRAFT, LIMITS, simulateSend, validate, type Draft, type Field } from '@/lib/contact';
import { PlumbScene } from '@/scenes';
import type { PlumbHandle } from '@/scenes/PlumbScene';
import styles from './Contact.module.css';

type Status = { phase: 'writing' } | { phase: 'sending' } | { phase: 'done' } | { phase: 'failed'; reason: string };

const profile = ramp(-0.8, 0.8);
const ORDER: Field[] = ['name', 'email', 'subject', 'message'];
const LABEL: Record<Field, string> = { name: 'Name', email: 'Email', subject: 'Subject', message: 'Message' };

/** Stable, so it runs once when the element appears and never steals focus again. */
const focusOnMount = (el: HTMLElement | null) => el?.focus();

export default function Contact() {
  const line = useRef<PlumbHandle>(null);
  const form = useRef<HTMLFormElement>(null);
  const failure = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const stacked = useMediaQuery('(max-width: 1023px)');

  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [status, setStatus] = useState<Status>({ phase: 'writing' });
  const [breakIt, setBreakIt] = useState(false);
  const [copied, setCopied] = useState(false);
  const [take, setTake] = useState(0);

  const errors = validate(draft);
  const sending = status.phase === 'sending';
  const done = status.phase === 'done';
  const shown = (field: Field) => (touched[field] ? errors[field] : undefined);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (status.phase === 'failed') failure.current?.focus();
  }, [status.phase]);

  const edit = (field: Field, value: string) => {
    setDraft((d) => ({ ...d, [field]: value }));
    line.current?.tap();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setTouched({ name: true, email: true, subject: true, message: true });
    const wrong = ORDER.find((f) => errors[f]);
    if (wrong) {
      line.current?.shake();
      form.current?.querySelector<HTMLElement>(`[name="${wrong}"]`)?.focus();
      return;
    }
    setStatus({ phase: 'sending' });
    request.current = new AbortController();
    try {
      await simulateSend(draft, { fail: breakIt, signal: request.current.signal });
      setStatus({ phase: 'done' });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      line.current?.shake();
      setStatus({ phase: 'failed', reason: (error as Error).message });
    }
  };

  const restart = () => {
    setDraft(EMPTY_DRAFT);
    setTouched({});
    setCopied(false);
    setTake((n) => n + 1);
    setStatus({ phase: 'writing' });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${draft.subject}\nFrom: ${draft.name} <${draft.email}>\n\n${draft.message}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const field = (name: Field, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const error = shown(name);
    return (
      <div className={styles.field} data-invalid={!!error}>
        <label htmlFor={`contact-${name}`}>{LABEL[name]}</label>
        <input
          id={`contact-${name}`}
          name={name}
          value={draft[name]}
          maxLength={LIMITS[name].max}
          required
          readOnly={sending}
          aria-invalid={!!error}
          aria-describedby={error ? `contact-${name}-error` : undefined}
          onChange={(e) => edit(name, e.target.value)}
          onBlur={() => draft[name] && setTouched((t) => ({ ...t, [name]: true }))}
          {...extra}
        />
        {error && (
          <p id={`contact-${name}-error`} className={styles.error}>
            {error}
          </p>
        )}
      </div>
    );
  };

  const messageError = shown('message');

  return (
    <section className={styles.page}>
      <div className={styles.scene}>
        <CanvasScene
          className={styles.canvas}
          camera={{ fov: 32, position: [0, 0.9, 11.6] }}
          cursor
          label="A brass plumb bob hangs on a cord from the top of the page. It sways as you type, and you can pull it."
          poster={asset('renders/plumb.webp')}
        >
          {/* A finished message lets go of the bob. Starting another hangs a new one. */}
          <PlumbScene key={take} api={line} cut={done} narrow={stacked} />
        </CanvasScene>
      </div>

      <div className={`wrap ${styles.inner}`}>
        <div className={styles.column}>
          <MassType as="h1" lines={['DROP US', 'A LINE']} label="Drop us a line" profile={profile} width={96} accrete className={styles.title} />

          <AnimatePresence mode="wait" initial={false}>
            {!done ? (
              <motion.div key="form" exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <p className={styles.notice}>
                  <strong>This form doesn’t send anything.</strong> GRAVITY LAB is a concept site without a server. Your message is checked here, in your browser, and goes no further.
                </p>

                <form ref={form} className={styles.form} onSubmit={submit} noValidate aria-busy={sending}>
                  {field('name', { autoComplete: 'name' })}
                  {field('email', { type: 'email', inputMode: 'email', autoComplete: 'email' })}
                  <div className={styles.wide}>{field('subject')}</div>
                  <div className={`${styles.field} ${styles.wide}`} data-invalid={!!messageError}>
                    <label htmlFor="contact-message">
                      Message
                      <span className={styles.counter} data-near={draft.message.length > LIMITS.message.max * 0.9}>
                        {draft.message.length} / {LIMITS.message.max}
                      </span>
                    </label>
                    <textarea
                      id="contact-message"
                      name="message"
                      rows={5}
                      value={draft.message}
                      maxLength={LIMITS.message.max}
                      required
                      readOnly={sending}
                      aria-invalid={!!messageError}
                      aria-describedby={messageError ? 'contact-message-error' : undefined}
                      onChange={(e) => edit('message', e.target.value)}
                      onBlur={() => draft.message && setTouched((t) => ({ ...t, message: true }))}
                    />
                    {messageError && (
                      <p id="contact-message-error" className={styles.error}>
                        {messageError}
                      </p>
                    )}
                  </div>

                  {status.phase === 'failed' && (
                    <div ref={failure} tabIndex={-1} role="alert" className={`${styles.failed} ${styles.wide}`}>
                      <p>{status.reason}</p>
                      <p>Everything you wrote is still here.</p>
                    </div>
                  )}

                  <div className={`${styles.actions} ${styles.wide}`}>
                    <Button type="submit" icon={Send} aria-disabled={sending} className={sending ? styles.busy : undefined}>
                      {sending ? 'Pretending to send' : status.phase === 'failed' ? 'Try again' : 'Send (simulated)'}
                    </Button>
                    <div className={styles.toggle}>
                      <Toggle label="Pretend the connection fails" checked={breakIt} onChange={setBreakIt} />
                    </div>
                  </div>
                </form>
              </motion.div>
            ) : (
              <motion.div key="done" className={styles.done} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
                <h2 ref={focusOnMount} tabIndex={-1}>
                  <Check size={28} strokeWidth={2.4} aria-hidden="true" />
                  Passed every check
                </h2>
                <p>
                  A real server would have accepted this, {draft.name.trim().split(/\s+/)[0]}. There isn’t one, so <strong>nobody has received it</strong>. Copy it if you want to keep it.
                </p>
                <dl>
                  <div>
                    <dt>Subject</dt>
                    <dd>{draft.subject}</dd>
                  </div>
                  <div>
                    <dt>Reply to</dt>
                    <dd>{draft.email}</dd>
                  </div>
                  <div>
                    <dt>Message</dt>
                    <dd className={styles.body}>{draft.message}</dd>
                  </div>
                </dl>
                <div className={styles.actions}>
                  <Button icon={copied ? Check : Copy} onClick={copy}>
                    {copied ? 'Copied' : 'Copy message'}
                  </Button>
                  <Button variant="outline" icon={RotateCcw} onClick={restart}>
                    Write another
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <p className="sr-only" role="status">
            {sending ? 'Simulating delivery' : copied ? 'Message copied' : ''}
          </p>
        </div>
      </div>
    </section>
  );
}
