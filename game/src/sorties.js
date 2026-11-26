// PETRICHOR campaign data: five sorties over one long day of the Corran Ridge
// fire, the people on the radio, six hangar upgrades, twelve medals and the
// landing grade table. Pure data + small pure functions, no rendering.

export const CAST = {
  ines: 'INES VARGA · Halden Dispatch',
  bram: 'OLD BRAM · Corran Lookout',
  dita: 'DITA SALO · Vale Observatory',
  you: 'KINGFISHER 7',
};

// time: key into world.js TIMES. wind: m/s toward +x (east, toward Halden) and +z.
// line: which stretch of the ridge starts burning [z0, z1] and how hard.
// spot: ember spot-fire chance per fully involved cell per second.
// crown: z-bands of dense timber that burn hot and run fast.
// protect: what loses the sortie if the front reaches it.
export const SORTIES = [
  {
    id: 1, name: 'FIRST LIGHT', time: 'morning', minutes: 10,
    wind: { x: 0.6, z: 0.0 }, line: [-40, 240], heat: 0.55, spot: 0.0, crown: [],
    protect: 'town', goal: 'Knock down the head of the Corran Ridge fire.',
    brief: 'Lightning lit Corran Ridge overnight. Light wind, one clean flank. Learn the scoop, learn the drop, bring Kingfisher home in one piece.',
    radio: [
      [2, 'ines', 'Kingfisher 7, Halden Dispatch. Fire is on the ridge spine, west of the lake. Scoop Lake Merrow and work the head.'],
      [40, 'bram', 'Bram on Corran Lookout. Smoke is lying down to the east. That is your wind, son.'],
      [120, 'ines', 'Good drop. Keep the line tight, every gap is a door for it.'],
    ],
  },
  {
    id: 2, name: 'WIND SHIFT', time: 'noon', minutes: 9,
    wind: { x: 1.5, z: -0.5 }, line: [-160, 380], heat: 0.7, spot: 0.010, crown: [[200, 360]],
    protect: 'town', goal: 'The wind turned east. Stop the run before it drops into Halden.',
    brief: 'Noon, and the wind has swung onto Halden. Expect spot fires downwind of the line and a crown run in the Merrow timber.',
    radio: [
      [2, 'ines', 'Kingfisher, the wind has backed east. Halden is downwind now. Hit the head, not the flank.'],
      [35, 'bram', 'Embers jumping the road! Spot fire east of the line — get it while it is small.'],
      [150, 'ines', 'Crown run in the Merrow stand. That timber will carry it fast.'],
    ],
  },
  {
    id: 3, name: 'THE OBSERVATORY', time: 'afternoon', minutes: 9,
    wind: { x: 1.2, z: 0.9 }, line: [120, 560], heat: 0.75, spot: 0.014, crown: [[380, 520]],
    protect: 'observatory', goal: 'Save the Vale Observatory on the north shoulder.',
    brief: 'Dita Salo will not leave the Vale Observatory without the plate archive. Paint a retardant line in front of it and hold it.',
    radio: [
      [2, 'dita', 'This is Dita at the Observatory. Ninety years of sky plates in here. I am not leaving them.'],
      [30, 'ines', 'Kingfisher, retardant is loaded. Paint the line between the fire and the dome.'],
      [140, 'dita', 'I can feel the heat on the glass. Please hurry.'],
    ],
  },
  {
    id: 4, name: 'CROWN RUN', time: 'dusk', minutes: 8,
    wind: { x: 1.9, z: -0.2 }, line: [-380, 560], heat: 0.85, spot: 0.018, crown: [[-300, -120], [260, 440]],
    protect: 'town', goal: 'The whole ridge is alight. Hold Halden through sunset.',
    brief: 'The full ridge is burning and the sun is going. Last light means last scoops. Hold Halden and land before dark.',
    radio: [
      [2, 'ines', 'All units, Halden is evacuating. Kingfisher, you are the only tanker still up. Make it count.'],
      [60, 'bram', 'It is crowning on both ends. I have never seen it run like this.'],
      [200, 'ines', 'Sun is down in ten. Land when the line holds.'],
    ],
  },
  {
    id: 5, name: 'NIGHT WATCH', time: 'night', minutes: 8,
    wind: { x: 0.8, z: 0.4 }, line: [-260, 460], heat: 0.4, spot: 0.006, crown: [],
    protect: 'town', goal: 'Mop up: catch every re-ignition before morning.',
    brief: 'The front is down, but wet ground dries and old fire wakes. Fly the ridge by the glow and put out every flare-up.',
    radio: [
      [2, 'ines', 'Last job, Kingfisher. The ridge is smouldering. Anything that wakes up, you put back to sleep.'],
      [50, 'bram', 'Flare-up on the south shoulder. Re-ignition where you wet it at noon.'],
      [180, 'ines', 'Halden is coming home tonight because of you. Bring her in.'],
    ],
  },
];

// Hangar upgrades, bought between sorties with credits (acres saved + grades).
export const UPGRADES = [
  { id: 'tank', key: '1', name: 'Bigger hopper', cost: 60, desc: '+30% water per scoop' },
  { id: 'scoop', key: '2', name: 'Fast scoop doors', cost: 50, desc: 'fills 40% faster' },
  { id: 'engine', key: '3', name: 'Uprated engine', cost: 80, desc: '+18% thrust, climbs heavy' },
  { id: 'foam', key: '4', name: 'Foam injector', cost: 70, desc: 'drops last twice as long' },
  { id: 'stab', key: '5', name: 'Gust damper', cost: 40, desc: 'halves ridge turbulence' },
  { id: 'fuel', key: '6', name: 'Ferry tank', cost: 45, desc: '+35% fuel endurance' },
];

// Twelve medals. Each check reads the sortie stats object built in main.js.
export const MEDALS = [
  { id: 'first', name: 'First Water', desc: 'Make your first drop', check: (s) => s.drops >= 1 },
  { id: 'scoop10', name: 'Merrow Regular', desc: 'Scoop 10 tanks in the campaign', check: (s) => s.totalScoops >= 10 },
  { id: 'butter', name: 'Butter', desc: 'S-grade landing', check: (s) => s.bestGrade === 'S' },
  { id: 'spotter', name: 'Spot On', desc: 'Kill a spot fire under 20 s old', check: (s) => s.quickSpot },
  { id: 'wake', name: 'Wake Up Call', desc: 'Catch 3 re-ignitions', check: (s) => s.reignitesKilled >= 3 },
  { id: 'dome', name: 'Starlight', desc: 'Save the Observatory', check: (s) => s.savedObservatory },
  { id: 'halden', name: 'Key to Halden', desc: 'Win Crown Run', check: (s) => s.wonCrown },
  { id: 'fuel', name: 'Fumes', desc: 'Land with under 5% fuel', check: (s) => s.landedOnFumes },
  { id: 'acre500', name: 'Five Hundred', desc: 'Save 500 acres', check: (s) => s.totalAcres >= 500 },
  { id: 'nostall', name: 'Clean Wings', desc: 'Finish a sortie without a stall warning', check: (s) => s.cleanWings },
  { id: 'fast', name: 'Quick Hands', desc: 'Contain a fire with half the clock left', check: (s) => s.halfClock },
  { id: 'campaign', name: 'Petrichor', desc: 'Finish all five sorties', check: (s) => s.sortiesWon >= 5 },
];

// Touchdown grade from sink rate (m/s), centreline offset (m) and speed (kt).
export function gradeLanding(sink, offset, kt) {
  let pts = 100;
  pts -= Math.max(0, sink - 0.8) * 18;
  pts -= Math.max(0, offset - 1.5) * 4;
  pts -= Math.max(0, Math.abs(kt - 62) - 8) * 1.5;
  pts = Math.max(0, Math.min(100, pts));
  const grade = pts >= 92 ? 'S' : pts >= 80 ? 'A' : pts >= 65 ? 'B' : pts >= 45 ? 'C' : 'D';
  return { grade, pts: Math.round(pts) };
}

export const GRADE_CREDITS = { S: 40, A: 30, B: 20, C: 10, D: 0 };
