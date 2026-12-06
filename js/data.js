// data.js
// Everything the story needs: the sectors on the way home, what the radio
// says in each one, star lore for hover clues, and the riddles.

// The journey home. The game puts these in a Queue and dequeues one per
// cleared sector. `ly` is how far Earth still is when you arrive there.
const SECTORS = [
  {
    code: 'I',
    name: 'Vesper Ridge',
    type: 'relay',
    stars: 7,
    ly: 1284,
    hue: 0,
    radio: [
      'ARK-7 // day 1. the ship is gone. the sky here is wrong. nothing sits where it should.',
      'WREN // seven relay stars answered my ping. lace them together and the beacon can breathe.',
      'WREN // power is thin. every lane you open costs light. spend as little as you can.',
    ],
    hint: 'an old sailor\'s rule: you never need a loop to reach everyone.',
  },
  {
    code: 'II',
    name: 'The Ash Veil',
    type: 'route',
    stars: 8,
    ly: 902,
    hue: 1,
    radio: [
      'ARK-7 // day 4. the beacon holds. now i move, one jump at a time.',
      'WREN // the next gate hides behind a name. solve the riddle, find the star.',
      'WREN // then plot the cheapest jumps to it. the veil eats fuel on the short lanes.',
    ],
    hint: 'the road with the fewest jumps is rarely the cheapest one.',
  },
  {
    code: 'III',
    name: 'Glass Orchard',
    type: 'relay',
    stars: 9,
    ly: 611,
    hue: 2,
    radio: [
      'ARK-7 // day 9. something answered the beacon. not earth. not yet.',
      'WREN // nine relays this time. same rule. one network, no wasted light.',
    ],
    hint: 'grow from one star: always take the cheapest lane that reaches someone new.',
  },
  {
    code: 'IV',
    name: 'The Quiet Meridian',
    type: 'route',
    stars: 10,
    ly: 287,
    hue: 1,
    radio: [
      'ARK-7 // day 13. my oxygen is a number now. i watch it like a clock.',
      'WREN // another gate, another riddle. the fuel cells will not forgive a long way round.',
    ],
    hint: 'settle the nearest star first. certainty spreads outward from where you stand.',
  },
  {
    code: 'V',
    name: 'Last Light',
    type: 'relay',
    stars: 11,
    ly: 41,
    hue: 2,
    radio: [
      'ARK-7 // day 17. one more relay. if this holds, the signal reaches the sun.',
      'WREN // eleven stars. this is the one that matters. make it clean.',
    ],
    hint: 'sort every lane by cost. take each one unless it closes a circle.',
  },
];

// Real facts, shown when you hover a star. Kept short on purpose.
const STAR_LORE = {
  Sirius: 'brightest star in earth\'s night sky. 8.6 light years from home.',
  Vega: 'was the pole star around 12,000 BC. it will be again, around AD 13,700.',
  Altair: 'spins once every nine hours or so, fast enough to flatten itself.',
  Deneb: 'shines nearly 200,000 times brighter than the sun.',
  Rigel: 'blue supergiant at the hunter\'s foot. about 860 light years out.',
  Polaris: 'earth\'s north star. not one star but a family of them.',
  Capella: 'looks like one point of light. it is four stars in two pairs.',
  Arcturus: 'brightest star of earth\'s northern sky. 37 light years away.',
  Aldebaran: 'the red eye of the bull. an old giant, 65 light years out.',
  Antares: 'its name means "rival of mars". heart of the scorpion.',
  Spica: 'two stars so close that tides pull them into egg shapes.',
  Procyon: 'its name means "before the dog". it rises just ahead of sirius.',
  Pollux: 'a giant star with a planet of its own, named thestias.',
  Castor: 'looks like one star. it is six.',
  Regulus: 'heart of the lion. spins so fast its waist bulges.',
  Mira: '"the wonderful". fades from sight and returns every eleven months.',
  Bellatrix: '"the female warrior". she guards the hunter\'s shoulder.',
  Mizar: 'with faint alcor beside it, an eyesight test for ancient soldiers.',
  Alcor: 'the faint rider beside mizar. if you can see it, your eyes are good.',
  Betelgeuse: 'red supergiant. it dimmed so much in 2019 people feared it would explode.',
  Fomalhaut: '"mouth of the fish". wrapped in a ring of dust and ice.',
  Canopus: 'second brightest star. spacecraft steer by it when the sun won\'t do.',
  Achernar: 'one of the flattest stars known. it spins itself into an egg.',
  Shaula: '"the raised tail". the scorpion\'s sting.',
  Electra: 'one of the seven sisters of the pleiades.',
  Maia: 'the eldest of the pleiades sisters, wrapped in blue nebula.',
};

// Route sectors pick one of these. The answer is the star you must reach.
const RIDDLES = [
  { answer: 'Aldebaran', text: 'the red eye of the bull never blinks. go where it watches from.' },
  { answer: 'Antares', text: 'find the rival of mars, burning in the scorpion\'s heart.' },
  { answer: 'Vega', text: 'find the star that held the north twelve thousand years ago, and will again.' },
  { answer: 'Bellatrix', text: 'the warrior woman guards the hunter\'s shoulder. reach her.' },
  { answer: 'Canopus', text: 'machines steer by me when they cannot see the sun. find me.' },
  { answer: 'Castor', text: 'i look like one star. i am six. find me.' },
  { answer: 'Mira', text: 'i breathe in and out of sight every eleven months. find me.' },
];

// When a relay network is finished, ARK-7 names the new constellation.
const CONSTELLATION_NAMES = [
  'The Lantern', 'Wren\'s Wing', 'The Long Way Home', 'The Folded Map',
  'The Quiet Bell', 'Ark\'s Compass', 'The Open Door', 'The Ember Thread',
];

const ENDING_LINES = [
  'HOUSTON // ark-7, this is houston. we have your signal.',
  'HOUSTON // we see you. hold on. we are coming.',
  'ARK-7 // copy. i\'ll keep the lights on.',
];

const LOST_LINES = [
  'WREN // oxygen reserve depleted.',
  'WREN // the beacon will keep calling. someone will hear it.',
];
