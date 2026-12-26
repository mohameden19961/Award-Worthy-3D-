export const PRIMARY_NAV = [
  { to: '/', label: 'Home' },
  { to: '/experiments', label: 'Experiments' },
  { to: '/universe', label: 'Universe' },
  { to: '/about', label: 'About' },
] as const;

export const EXPERIMENT_NAV = [
  { to: '/experiments/gravity', label: 'Gravity Field' },
  { to: '/experiments/collision', label: 'Collision Theory' },
  { to: '/experiments/orbits', label: 'Orbital Mechanics' },
] as const;

export const LAB_NAV = [
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
] as const;

/** The person behind the project, credited at the bottom of every page. */
export const AUTHOR = { name: 'Abdy Mohameden', href: 'https://abdy-mohameden.vercel.app/' } as const;

/**
 * GitHub opens this project's source. GRAVITY LAB is a concept brand without other accounts, so
 * the rest open each network's front page. Swap in real profile URLs here when they exist.
 */
export const SOCIAL_LINKS = [
  { href: 'https://www.instagram.com/', label: 'Instagram' },
  { href: 'https://www.youtube.com/', label: 'YouTube' },
  { href: 'https://www.linkedin.com/', label: 'LinkedIn' },
  { href: 'https://github.com/mohameden19961/Award-Worthy-3D-', label: 'GitHub' },
] as const;
