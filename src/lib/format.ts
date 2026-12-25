const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

/** 1.98e30 becomes "1.98 × 10³⁰". */
export function scientific(value: number, digits = 2) {
  const [mantissa, exponent] = value.toExponential(digits).split('e');
  const exp = String(Number(exponent)).split('').map((c) => SUPERSCRIPTS[c] ?? c).join('');
  return `${mantissa} × 10${exp}`;
}

export function fixed(value: number, digits = 1) {
  const v = value.toFixed(digits);
  return Number(v) === 0 ? (0).toFixed(digits) : v.replace('-', '−');
}

/** "A", "A and B", "A, B and C". */
export const listOf = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Seconds to a readable duration across twelve orders of magnitude. */
export function duration(seconds: number) {
  if (seconds >= 0.1) return `${seconds.toFixed(2)} s`;
  if (seconds >= 1e-3) return `${(seconds * 1e3).toPrecision(3)} ms`;
  if (seconds >= 1e-6) return `${(seconds * 1e6).toPrecision(3)} µs`;
  return `${(seconds * 1e9).toPrecision(3)} ns`;
}
