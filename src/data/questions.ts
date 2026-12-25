export interface Question {
  year: number;
  /** Shown instead of the bare year where the date is approximate. */
  when?: string;
  who: string;
  question: string;
  answer: string;
  to: string;
  action: string;
}

/** Good questions, and how long it took somebody to go and check. */
export const QUESTIONS: Question[] = [
  {
    year: 1604,
    when: 'About 1604',
    who: 'Galileo Galilei',
    question: 'Does a falling thing gain speed evenly?',
    answer: 'Falling is too quick to time, so he slowed it down with a ramp and weighed the water that ran from a jar. Four times the distance took twice the time.',
    to: '/experiments/gravity?study=drop&world=moon',
    action: 'Drop three spheres',
  },
  {
    year: 1687,
    who: 'Isaac Newton',
    question: 'Why doesn’t the Moon come down?',
    answer: 'It does, all the time. It is also moving sideways, so it keeps missing. One rule covers the Moon and anything you have ever dropped.',
    to: '/experiments/orbits?study=circular',
    action: 'Launch a planet',
  },
  {
    year: 1740,
    who: 'Émilie du Châtelet',
    question: 'What does twice the speed cost?',
    answer: 'Four times as much. She set out the evidence from brass balls dropped into soft clay, where double the speed left a dent four times as deep.',
    to: '/experiments/collision?setup=break',
    action: 'Follow the energy',
  },
  {
    year: 1798,
    who: 'Henry Cavendish',
    question: 'How much does the Earth weigh?',
    answer: 'He hung two lead balls from a wire in a sealed room, brought two larger ones close, and watched the wire twist through a telescope. He came within about one percent.',
    to: '/experiments/gravity?study=cluster&world=void',
    action: 'Watch masses attract',
  },
  {
    year: 1907,
    who: 'Albert Einstein',
    question: 'What does a falling person feel?',
    answer: 'Nothing at all. He was at his desk in the Bern patent office, and later called it the happiest thought of his life. It took eight more years to work out what it meant.',
    to: '/universe?object=earth',
    action: 'Compare nine gravities',
  },
  {
    year: 2015,
    who: 'The LIGO collaboration',
    question: 'Can you feel two black holes collide?',
    answer: 'Only just. A merger more than a billion light years away moved mirrors in Louisiana and Washington State by far less than the width of a proton.',
    to: '/universe?object=sagittarius',
    action: 'Visit a black hole',
  },
];
