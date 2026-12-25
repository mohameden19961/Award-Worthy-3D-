/** The mark: a mass resting in the dent it makes. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M1 11.500h7c2.900 0 3.200 13 8 13s5.100-13 8-13h7" stroke="var(--primary)" strokeWidth="2.200" strokeLinecap="round" />
      <circle className="logo-mass" cx="16" cy="12.500" r="5.600" fill="currentColor" />
    </svg>
  );
}
