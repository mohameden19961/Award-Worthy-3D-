export type Field = 'name' | 'email' | 'subject' | 'message';
export type Draft = Record<Field, string>;

export const EMPTY_DRAFT: Draft = { name: '', email: '', subject: '', message: '' };

export const LIMITS: Record<Field, { min: number; max: number }> = {
  name: { min: 2, max: 80 },
  email: { min: 5, max: 254 },
  subject: { min: 3, max: 120 },
  message: { min: 20, max: 2000 },
};

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** One message per field that needs attention. Each says what to do, not just what is wrong. */
export function validate(draft: Draft): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  const name = draft.name.trim();
  const email = draft.email.trim();
  const subject = draft.subject.trim();
  const message = draft.message.trim();

  if (!name) errors.name = 'Enter your name.';
  else if (name.length < LIMITS.name.min) errors.name = 'Use at least two characters.';

  if (!email) errors.email = 'Enter your email address.';
  else if (!EMAIL.test(email)) errors.email = 'Enter an address like ada@example.com.';

  if (!subject) errors.subject = 'Say what this is about.';
  else if (subject.length < LIMITS.subject.min) errors.subject = 'Use at least three characters.';

  if (!message) errors.message = 'Write a message.';
  else if (message.length < LIMITS.message.min) {
    const missing = LIMITS.message.min - message.length;
    errors.message = `Write ${missing} more ${missing === 1 ? 'character' : 'characters'}.`;
  }
  return errors;
}

interface Options {
  /** Force the failure path. */
  fail?: boolean;
  signal?: AbortSignal;
  delay?: number;
}

/**
 * Stands in for a network request. No data leaves the page: this waits, then resolves or
 * rejects. Replace the body with a `fetch` to connect the form to a real endpoint.
 */
export function simulateSend(draft: Draft, { fail = false, signal, delay = 1400 }: Options = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (fail) reject(new Error('The simulated connection dropped before the message arrived.'));
      else if (typeof navigator !== 'undefined' && navigator.onLine === false) reject(new Error('You appear to be offline, so a real message could not have been sent.'));
      else if (Object.keys(validate(draft)).length) reject(new Error('The message did not pass the final check.'));
      else resolve();
    }, delay);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Cancelled', 'AbortError'));
    });
  });
}
