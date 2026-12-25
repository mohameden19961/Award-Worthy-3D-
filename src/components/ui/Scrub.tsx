import type { InputHTMLAttributes } from 'react';
import styles from './Scrub.module.css';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & { 'aria-label': string };

/**
 * An invisible slider laid over a picture that follows the pointer. It gives keyboards, touch
 * and screen readers the same control. The picture's frame shows the focus.
 */
export const Scrub = (props: Props) => <input {...props} type="range" className={styles.scrub} />;
