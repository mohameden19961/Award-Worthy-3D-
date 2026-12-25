export type ExperimentId = 'gravity' | 'collision' | 'orbits';

export interface Experiment {
  id: ExperimentId;
  to: string;
  title: string;
  /** Two display lines. */
  lines: [string, string];
  /** One line for lists. */
  question: string;
  summary: string;
  cta: string;
  accent: string;
}

export const EXPERIMENTS: Record<ExperimentId, Experiment> = {
  gravity: {
    id: 'gravity',
    to: '/experiments/gravity',
    title: 'Gravity Field',
    lines: ['GRAVITY', 'FIELD'],
    question: 'Does heavier mean faster?',
    summary:
      'Every mass bends the space around it, and everything else follows the bend. Drop spheres on five worlds, then take the ground away and let them pull on each other.',
    cta: 'Bend some space',
    accent: '#8b7cff',
  },
  collision: {
    id: 'collision',
    to: '/experiments/collision',
    title: 'Collision Theory',
    lines: ['COLLISION', 'THEORY'],
    question: 'Where does the energy go?',
    summary:
      'Two objects meet for a few milliseconds and leave with new velocities. Momentum always survives the exchange. Energy often does not, and you get to decide how much is lost.',
    cta: 'Cause a collision',
    accent: '#ffb27a',
  },
  orbits: {
    id: 'orbits',
    to: '/experiments/orbits',
    title: 'Orbital Mechanics',
    lines: ['ORBITAL', 'MECHANICS'],
    question: 'Why doesn’t the Moon fall?',
    summary:
      'It does. It just moves sideways fast enough to keep missing. Launch planets, change their speed, and find the thin line between falling in and never coming back.',
    cta: 'Launch a planet',
    accent: '#49d9ff',
  },
};

export type Topic = 'gravity' | 'energy' | 'momentum' | 'motion';

export const TOPICS: ReadonlyArray<{ value: Topic | 'all'; label: string }> = [
  { value: 'all', label: 'Everything' },
  { value: 'gravity', label: 'Gravity' },
  { value: 'motion', label: 'Motion' },
  { value: 'energy', label: 'Energy' },
  { value: 'momentum', label: 'Momentum' },
];

export interface Study {
  id: string;
  lab: ExperimentId;
  title: string;
  /** What to watch for. */
  watch: string;
  topics: Topic[];
  /** Opens the lab already configured. */
  to: string;
}

/** Set-ups that open a lab in a particular state. Every one is a working deep link. */
export const STUDIES: Study[] = [
  { id: 'drop', lab: 'gravity', title: 'Galileo’s drop', watch: 'Three masses released together. On the Moon they land together too.', topics: ['gravity', 'motion'], to: '/experiments/gravity?study=drop&world=moon' },
  { id: 'terminal', lab: 'gravity', title: 'Terminal velocity', watch: 'The same drop in thick air. The light sphere stops accelerating first.', topics: ['gravity', 'motion'], to: '/experiments/gravity?study=drop&world=earth' },
  { id: 'cluster', lab: 'gravity', title: 'Cluster collapse', watch: 'A dozen spheres with nothing but each other to fall toward.', topics: ['gravity', 'energy'], to: '/experiments/gravity?study=cluster&world=void' },
  { id: 'pair', lab: 'gravity', title: 'Binary pair', watch: 'Two equal masses circle a point in empty space between them.', topics: ['gravity', 'motion'], to: '/experiments/gravity?study=binary&world=void' },
  { id: 'break', lab: 'collision', title: 'The break', watch: 'One fast sphere hands its momentum to fifteen others.', topics: ['momentum', 'energy'], to: '/experiments/collision?setup=break' },
  { id: 'cradle', lab: 'collision', title: 'Newton’s cradle', watch: 'Lift one, one leaves. Lift two, two leave.', topics: ['momentum', 'energy'], to: '/experiments/collision?setup=cradle' },
  { id: 'tower', lab: 'collision', title: 'Tower', watch: 'Friction holds it up. Turn friction down and wait.', topics: ['energy', 'motion'], to: '/experiments/collision?setup=tower' },
  { id: 'circle', lab: 'orbits', title: 'Circular orbits', watch: 'The one speed at each distance where falling and missing cancel out.', topics: ['gravity', 'motion'], to: '/experiments/orbits?speed=1' },
  { id: 'ellipse', lab: 'orbits', title: 'Equal areas', watch: 'Too slow for a circle, so planets dive, race round and climb back out.', topics: ['gravity', 'motion', 'energy'], to: '/experiments/orbits?speed=0.8&areas=1' },
  { id: 'escape', lab: 'orbits', title: 'Escape velocity', watch: 'At 1.41 times circular speed, the ellipse opens and never closes.', topics: ['energy', 'motion'], to: '/experiments/orbits?speed=1.42' },
];
