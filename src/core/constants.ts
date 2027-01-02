import type {
  BallSkin,
  CueSkin,
  CushionRailPoly,
  CushionSegment,
  FeltTheme,
  League,
  Pocket,
  ShopSet,
  SpecialSet,
  TableConfig,
} from './types.ts';

export const PLAY_WIDTH = 900;
export const PLAY_HEIGHT = 450;
export const RAIL_WIDTH = 52;
export const BALL_RADIUS = 13;

export const CORNER_POCKET_RADIUS = 23;
export const SIDE_POCKET_RADIUS = 20.5;
export const CORNER_GAP = 32;
export const SIDE_HALF_GAP = 27;
export const CUSHION_DEPTH = 15;

export const PHYSICS_SUBSTEPS = 8;
export const FIXED_DT = 1 / 60;
export const MAX_SHOT_SPEED = 1180;
export const MIN_SHOT_SPEED = 68;

/** Linear deceleration on the felt (px/s^2) — balanced glide (−5% friction) */
export const ROLLING_FRICTION = 147;
/** Subtle viscous damping per 60Hz frame (−5% drag) */
export const LINEAR_DAMPING = 0.9979;
/** Velocity below which a ball is considered stopped */
export const STOP_SPEED_THRESHOLD = 3.8;
/** Ball-to-ball restitution */
export const BALL_RESTITUTION = 0.96;
/** Ball-to-cushion restitution */
export const CUSHION_RESTITUTION = 0.82;
/** How strongly spin decays per second */
export const SPIN_DECAY_PER_SEC = 1.25;
/** Strength of follow/draw transfer after first ball collision */
export const FOLLOW_DRAW_FACTOR = 0.45;
/** Strength of horizontal English deflection on cushions */
export const ENGLISH_CUSHION_FACTOR = 0.30;

const BUILT_GEOMETRY = buildTableGeometry(PLAY_WIDTH, PLAY_HEIGHT);

export const TABLE_CONFIG: TableConfig = {
  playWidth: PLAY_WIDTH,
  playHeight: PLAY_HEIGHT,
  railWidth: RAIL_WIDTH,
  ballRadius: BALL_RADIUS,
  headStringX: PLAY_WIDTH * 0.25,
  footSpot: { x: PLAY_WIDTH * 0.72, y: PLAY_HEIGHT * 0.5 },
  headSpot: { x: PLAY_WIDTH * 0.24, y: PLAY_HEIGHT * 0.5 },
  pockets: createPockets(PLAY_WIDTH, PLAY_HEIGHT),
  cushions: BUILT_GEOMETRY.cushions,
  railPolys: BUILT_GEOMETRY.railPolys,
};

function createPockets(w: number, h: number): Pocket[] {
  return [
    {
      id: 0,
      x: -4,
      y: -4,
      radius: CORNER_POCKET_RADIUS,
      visualRadius: 24,
      kind: 'corner',
    },
    {
      id: 1,
      x: w / 2,
      y: -9,
      radius: SIDE_POCKET_RADIUS,
      visualRadius: 22,
      kind: 'side',
    },
    {
      id: 2,
      x: w + 4,
      y: -4,
      radius: CORNER_POCKET_RADIUS,
      visualRadius: 24,
      kind: 'corner',
    },
    {
      id: 3,
      x: -4,
      y: h + 4,
      radius: CORNER_POCKET_RADIUS,
      visualRadius: 24,
      kind: 'corner',
    },
    {
      id: 4,
      x: w / 2,
      y: h + 9,
      radius: SIDE_POCKET_RADIUS,
      visualRadius: 22,
      kind: 'side',
    },
    {
      id: 5,
      x: w + 4,
      y: h + 4,
      radius: CORNER_POCKET_RADIUS,
      visualRadius: 24,
      kind: 'corner',
    },
  ];
}

/**
 * Builds the exact 6 cushion rail polygons and matching physics collision segments
 * (including angled pocket jaws) so rendered rails and ball bounces match 1:1.
 */
function buildTableGeometry(
  w: number,
  h: number,
): { cushions: CushionSegment[]; railPolys: CushionRailPoly[] } {
  const cg = CORNER_GAP;
  const sg = SIDE_HALF_GAP;
  const cd = CUSHION_DEPTH;
  const mid = w / 2;

  const railPolys: CushionRailPoly[] = [
    // Top-left rail
    {
      points: [
        { x: cg - 13, y: -cd },
        { x: mid - sg + 5, y: -cd },
        { x: mid - sg, y: 0 },
        { x: cg, y: 0 },
      ],
      facingStart: { x: cg, y: 0 },
      facingEnd: { x: mid - sg, y: 0 },
    },
    // Top-right rail
    {
      points: [
        { x: mid + sg - 5, y: -cd },
        { x: w - cg + 13, y: -cd },
        { x: w - cg, y: 0 },
        { x: mid + sg, y: 0 },
      ],
      facingStart: { x: mid + sg, y: 0 },
      facingEnd: { x: w - cg, y: 0 },
    },
    // Bottom-left rail
    {
      points: [
        { x: cg, y: h },
        { x: mid - sg, y: h },
        { x: mid - sg + 5, y: h + cd },
        { x: cg - 13, y: h + cd },
      ],
      facingStart: { x: cg, y: h },
      facingEnd: { x: mid - sg, y: h },
    },
    // Bottom-right rail
    {
      points: [
        { x: mid + sg, y: h },
        { x: w - cg, y: h },
        { x: w - cg + 13, y: h + cd },
        { x: mid + sg - 5, y: h + cd },
      ],
      facingStart: { x: mid + sg, y: h },
      facingEnd: { x: w - cg, y: h },
    },
    // Left rail
    {
      points: [
        { x: -cd, y: cg - 13 },
        { x: 0, y: cg },
        { x: 0, y: h - cg },
        { x: -cd, y: h - cg + 13 },
      ],
      facingStart: { x: 0, y: cg },
      facingEnd: { x: 0, y: h - cg },
    },
    // Right rail
    {
      points: [
        { x: w, y: cg },
        { x: w + cd, y: cg - 13 },
        { x: w + cd, y: h - cg + 13 },
        { x: w, y: h - cg },
      ],
      facingStart: { x: w, y: cg },
      facingEnd: { x: w, y: h - cg },
    },
  ];

  // Emit exact active edges (left jaw, main cushion face, right jaw) for all 6 rails
  const cushions: CushionSegment[] = [
    // Top-left
    { ax: cg - 13, ay: -cd, bx: cg, by: 0, kind: 'jaw' },
    { ax: cg, ay: 0, bx: mid - sg, by: 0, kind: 'rail' },
    { ax: mid - sg, ay: 0, bx: mid - sg + 5, by: -cd, kind: 'jaw' },
    // Top-right
    { ax: mid + sg - 5, ay: -cd, bx: mid + sg, by: 0, kind: 'jaw' },
    { ax: mid + sg, ay: 0, bx: w - cg, by: 0, kind: 'rail' },
    { ax: w - cg, ay: 0, bx: w - cg + 13, by: -cd, kind: 'jaw' },
    // Bottom-left
    { ax: cg - 13, ay: h + cd, bx: cg, by: h, kind: 'jaw' },
    { ax: cg, ay: h, bx: mid - sg, by: h, kind: 'rail' },
    { ax: mid - sg, ay: h, bx: mid - sg + 5, by: h + cd, kind: 'jaw' },
    // Bottom-right
    { ax: mid + sg - 5, ay: h + cd, bx: mid + sg, by: h, kind: 'jaw' },
    { ax: mid + sg, ay: h, bx: w - cg, by: h, kind: 'rail' },
    { ax: w - cg, ay: h, bx: w - cg + 13, by: h + cd, kind: 'jaw' },
    // Left
    { ax: -cd, ay: cg - 13, bx: 0, by: cg, kind: 'jaw' },
    { ax: 0, ay: cg, bx: 0, by: h - cg, kind: 'rail' },
    { ax: 0, ay: h - cg, bx: -cd, by: h - cg + 13, kind: 'jaw' },
    // Right
    { ax: w + cd, ay: cg - 13, bx: w, by: cg, kind: 'jaw' },
    { ax: w, ay: cg, bx: w, by: h - cg, kind: 'rail' },
    { ax: w, ay: h - cg, bx: w + cd, by: h - cg + 13, kind: 'jaw' },
  ];

  return { cushions, railPolys };
}

export const BALL_COLORS: Record<number, string> = {
  0: '#f2e6c9', // Marfil Vintage cue ball
  1: '#d99b1e', // Antique Ochre Yellow
  2: '#254a78', // Slate Navy Blue
  3: '#a63029', // Vintage Brick Red
  4: '#5b3a63', // Muted Plum
  5: '#c45e20', // Burnt Copper Orange
  6: '#286646', // Classic Pine Green
  7: '#6e2323', // Deep Wine Maroon
  8: '#1c1816', // Warm Obsidian 8-ball
  9: '#d99b1e',
  10: '#254a78',
  11: '#a63029',
  12: '#5b3a63',
  13: '#c45e20',
  14: '#286646',
  15: '#6e2323',
};

export const BALL_SKINS: BallSkin[] = [
  {
    id: 'vintage-cream',
    name: 'Marfil Vintage',
    description: 'Resina color crema y tonos clásicos de bar',
    style: 'classic',
    baseColor: '#f2e6c9',
    cueDotColor: '#9f2a2b',
    colors: { ...BALL_COLORS },
    cost: 0,
  },
  {
    id: 'carved-wood',
    name: 'Madera Tallada',
    description: 'Bolas de madera con stickers y cortes tallados en rayadas',
    style: 'wood',
    baseColor: '#dec194', // Pale turned birch cue ball
    cueDotColor: '#3b2110', // Burnt pyrography dots
    colors: {
      0: '#dec194',
      1: '#b57c42', // Miel / Roble claro
      2: '#8a562d', // Nogal medio
      3: '#9e5034', // Caoba rojizo
      4: '#6e422b', // Castaño oscuro
      5: '#bd7236', // Cedro cálido
      6: '#7c5f36', // Olivo / Teca
      7: '#693424', // Cerezo tostado
      8: '#2b1c12', // Ébano quemado
      9: '#b57c42',
      10: '#8a562d',
      11: '#9e5034',
      12: '#6e422b',
      13: '#bd7236',
      14: '#7c5f36',
      15: '#693424',
    },
    cost: 250,
  },
  {
    id: 'swiss-holes',
    name: 'Perforadas',
    description: 'Bolas con agujeros 3D perforados que giran al rodar',
    style: 'holed',
    baseColor: '#e6e2d8',
    cueDotColor: '#ef4444',
    colors: {
      0: '#e6e2d8',
      1: '#e0a82e',
      2: '#3268a8',
      3: '#c8423a',
      4: '#754b8c',
      5: '#d96e26',
      6: '#2e8a5c',
      7: '#8f3038',
      8: '#32363e',
      9: '#e0a82e',
      10: '#3268a8',
      11: '#c8423a',
      12: '#754b8c',
      13: '#d96e26',
      14: '#2e8a5c',
      15: '#8f3038',
    },
    cost: 250,
  },
  {
    id: 'toy-plastic',
    name: 'Plástico Brillante',
    description: 'Bolas de plástico moldeado con brillo fuerte y línea de unión',
    style: 'plastic',
    baseColor: '#ffffff',
    cueDotColor: '#ff1f5a',
    colors: {
      0: '#ffffff',
      1: '#ffe100', // Amarillo juguete
      2: '#008cff', // Azul eléctrico
      3: '#ff2b3d', // Rojo cereza plástico
      4: '#9b30ff', // Violeta vivo
      5: '#ff7b00', // Naranja brillante
      6: '#00c853', // Verde plástico
      7: '#d81b60', // Fucsia juguete
      8: '#111318', // Negro brillante
      9: '#ffe100',
      10: '#008cff',
      11: '#ff2b3d',
      12: '#9b30ff',
      13: '#ff7b00',
      14: '#00c853',
      15: '#d81b60',
    },
    cost: 250,
  },
  {
    id: 'crystal-water',
    name: 'Cristal Marino',
    description: 'Esferas de cristal llenas de agua que se agita al girar',
    style: 'water-crystal',
    baseColor: '#ffffff',
    cueDotColor: '#d92638',
    colors: {
      0: '#ffffff',
      1: '#ffd447',
      2: '#00b4ff',
      3: '#ff5277',
      4: '#a774ff',
      5: '#ff9642',
      6: '#20e3b2',
      7: '#e040fb',
      8: '#082038',
      9: '#ffd447',
      10: '#00b4ff',
      11: '#ff5277',
      12: '#a774ff',
      13: '#ff9642',
      14: '#20e3b2',
      15: '#e040fb',
    },
    cost: 5000,
    specialOnly: true,
  },
];

export const FELT_THEMES: FeltTheme[] = [
  {
    id: 'classic-green',
    name: 'Esmeralda Club',
    feltMain: '#0f7a53',
    feltLight: '#1fa971',
    feltDark: '#063d29',
    railWood: '#4a2b1b',
    railWoodHighlight: '#7a4b2f',
    railBorder: '#24130b',
    trimAccent: '#e2b55a',
    cushionMain: '#0b5c3e',
    cushionBevel: '#22b37a',
    pocketMetal: '#d9b15c',
    lampTint: '#fff3cc',
    cost: 0,
  },
  {
    id: 'tournament-blue',
    name: 'Zafiro Torneo',
    feltMain: '#1458a8',
    feltLight: '#2882e0',
    feltDark: '#0a2d5c',
    railWood: '#2b2019',
    railWoodHighlight: '#544033',
    railBorder: '#140e0b',
    trimAccent: '#7dd3fc',
    cushionMain: '#0e4280',
    cushionBevel: '#3898f0',
    pocketMetal: '#cbd5e1',
    lampTint: '#e0f2fe',
    cost: 250,
  },
  {
    id: 'burgundy-red',
    name: 'Neón Burdeos',
    feltMain: '#8f1d41',
    feltLight: '#c22b5b',
    feltDark: '#470b1f',
    railWood: '#221728',
    railWoodHighlight: '#412b4d',
    railBorder: '#110a14',
    trimAccent: '#f472b6',
    cushionMain: '#6d1330',
    cushionBevel: '#d93d70',
    pocketMetal: '#f5b800',
    lampTint: '#ffe4ec',
    cost: 250,
    wearStyle: 'neon',
  },
  {
    id: 'slate-obsidian',
    name: 'Pizarra Grafito',
    feltMain: '#2e343d',
    feltLight: '#434b57',
    feltDark: '#16191f',
    railWood: '#181b20',
    railWoodHighlight: '#323842',
    railBorder: '#090a0d',
    trimAccent: '#9ca3af',
    cushionMain: '#21252c',
    cushionBevel: '#6e7682',
    pocketMetal: '#a8b0bc',
    lampTint: '#e5e7eb',
    cost: 250,
    wearStyle: 'clean',
  },
  {
    id: 'special-atlantis-table',
    name: 'Fondo de Atlántida',
    feltMain: '#0b4f6e',
    feltLight: '#1888a8',
    feltDark: '#041f30',
    railWood: '#122c3f',
    railWoodHighlight: '#275978',
    railBorder: '#061420',
    trimAccent: '#38f2ff',
    cushionMain: '#083a52',
    cushionBevel: '#3ef0ff',
    pocketMetal: '#f5c856',
    lampTint: '#7cf7ff',
    cost: 5000,
    wearStyle: 'atlantis',
    specialOnly: true,
  },
  // === 10 Thematic League Tables (unlocked by winning each league's 3-win tournament) ===
  {
    id: 'league-1-rusty',
    name: 'Rincón Oxidado',
    feltMain: '#4d5d42',
    feltLight: '#607050',
    feltDark: '#262e20',
    railWood: '#4d3a2c',
    railWoodHighlight: '#6b5340',
    railBorder: '#211811',
    trimAccent: '#8c6b4d',
    cushionMain: '#3b4831',
    cushionBevel: '#5c6a4a',
    pocketMetal: '#75543e',
    lampTint: '#f2dfb0',
    cost: 0,
    wearStyle: 'ruined',
    unlockLeagueTier: 1,
  },
  {
    id: 'league-2-cantina',
    name: 'Cantina Vieja',
    feltMain: '#425e48',
    feltLight: '#54735a',
    feltDark: '#223326',
    railWood: '#4e3322',
    railWoodHighlight: '#6e4a33',
    railBorder: '#23140b',
    trimAccent: '#a1774b',
    cushionMain: '#324837',
    cushionBevel: '#527058',
    pocketMetal: '#9c6e46',
    lampTint: '#ffe6bd',
    cost: 0,
    wearStyle: 'worn',
    unlockLeagueTier: 2,
  },
  {
    id: 'league-3-tasca',
    name: 'Tasca del Barrio',
    feltMain: '#2b6154',
    feltLight: '#3a7a6a',
    feltDark: '#163830',
    railWood: '#4f311d',
    railWoodHighlight: '#73482d',
    railBorder: '#24150c',
    trimAccent: '#c2924e',
    cushionMain: '#214c41',
    cushionBevel: '#3c806f',
    pocketMetal: '#b88948',
    lampTint: '#fff0c9',
    cost: 0,
    wearStyle: 'worn',
    unlockLeagueTier: 3,
  },
  {
    id: 'league-4-clover',
    name: 'El Trébol',
    feltMain: '#187544',
    feltLight: '#24995a',
    feltDark: '#0b4225',
    railWood: '#5c3820',
    railWoodHighlight: '#855331',
    railBorder: '#29170b',
    trimAccent: '#e2b55a',
    cushionMain: '#115933',
    cushionBevel: '#2ab36b',
    pocketMetal: '#d9a94e',
    lampTint: '#fff4d1',
    cost: 0,
    wearStyle: 'clean',
    unlockLeagueTier: 4,
  },
  {
    id: 'league-5-retro',
    name: 'Salón Retro 89',
    feltMain: '#155c70',
    feltLight: '#1f88a3',
    feltDark: '#0b2f3b',
    railWood: '#2c1e38',
    railWoodHighlight: '#503466',
    railBorder: '#160d1d',
    trimAccent: '#f472b6',
    cushionMain: '#0f4554',
    cushionBevel: '#22d3ee',
    pocketMetal: '#e879f9',
    lampTint: '#e0f7ff',
    cost: 0,
    wearStyle: 'neon',
    unlockLeagueTier: 5,
  },
  {
    id: 'league-6-city',
    name: 'Copa Ciudad',
    feltMain: '#17629c',
    feltLight: '#2782c9',
    feltDark: '#0c3557',
    railWood: '#3a2b24',
    railWoodHighlight: '#5f493e',
    railBorder: '#1a1310',
    trimAccent: '#cbd5e1',
    cushionMain: '#104975',
    cushionBevel: '#38bdf8',
    pocketMetal: '#dbe4ec',
    lampTint: '#e8f4ff',
    cost: 0,
    wearStyle: 'clean',
    unlockLeagueTier: 6,
  },
  {
    id: 'league-7-emerald',
    name: 'Club Privado',
    feltMain: '#0b6647',
    feltLight: '#139166',
    feltDark: '#053323',
    railWood: '#381c18',
    railWoodHighlight: '#63332c',
    railBorder: '#1c0c0a',
    trimAccent: '#f0cc75',
    cushionMain: '#084c35',
    cushionBevel: '#1ab881',
    pocketMetal: '#e8c060',
    lampTint: '#fff6d6',
    cost: 0,
    wearStyle: 'luxury',
    unlockLeagueTier: 7,
  },
  {
    id: 'league-8-regional',
    name: 'Liga Maestros',
    feltMain: '#284b6e',
    feltLight: '#3c6b99',
    feltDark: '#14283d',
    railWood: '#1e222b',
    railWoodHighlight: '#373e4f',
    railBorder: '#0d0f14',
    trimAccent: '#e2e8f0',
    cushionMain: '#1d3752',
    cushionBevel: '#60a5fa',
    pocketMetal: '#e2e8f0',
    lampTint: '#eef6ff',
    cost: 0,
    wearStyle: 'luxury',
    unlockLeagueTier: 8,
  },
  {
    id: 'league-9-national',
    name: 'Copa Nacional',
    feltMain: '#7d1b2e',
    feltLight: '#ab2741',
    feltDark: '#420d17',
    railWood: '#2c1712',
    railWoodHighlight: '#542d24',
    railBorder: '#160a08',
    trimAccent: '#f5b800',
    cushionMain: '#5e1321',
    cushionBevel: '#e13b5c',
    pocketMetal: '#f5c23b',
    lampTint: '#ffeed9',
    cost: 0,
    wearStyle: 'luxury',
    unlockLeagueTier: 9,
  },
  {
    id: 'league-10-world',
    name: 'Final Mundial',
    feltMain: '#0d315e',
    feltLight: '#17549e',
    feltDark: '#061933',
    railWood: '#1a1621',
    railWoodHighlight: '#372e47',
    railBorder: '#09070d',
    trimAccent: '#ffd84d',
    cushionMain: '#092242',
    cushionBevel: '#38bdf8',
    pocketMetal: '#ffd84d',
    lampTint: '#e6f7ff',
    cost: 0,
    wearStyle: 'neon',
    unlockLeagueTier: 10,
  },
];

export const CUE_SKINS: CueSkin[] = [
  {
    id: 'classic-maple',
    name: 'Clásico Arce',
    shaftColor: '#e8c48d',
    buttColor: '#4c2c1b',
    woodDark: '#23130b',
    pointColor: '#1e120b',
    veneerColor: '#e8d9be',
    inlayColor: '#e8d9be',
    wrapColor: '#2d241f',
    wrapStyle: 'linen',
    collarColor: '#d9b15c',
    tipColor: '#3b82b6',
    leatherTipColor: '#4b3121',
    cost: 0,
  },
  {
    id: 'club-teal',
    name: 'Esmeralda Pro',
    shaftColor: '#f0d8b0',
    buttColor: '#134232',
    woodDark: '#092119',
    pointColor: '#101417',
    veneerColor: '#d8e3e7',
    inlayColor: '#5eead4',
    wrapColor: '#17191c',
    wrapStyle: 'leather',
    collarColor: '#d6dde3',
    tipColor: '#2e9bb0',
    leatherTipColor: '#3e291d',
    cost: 250,
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidiana Oro',
    shaftColor: '#ebd7b5',
    buttColor: '#181a20',
    woodDark: '#0a0b0e',
    pointColor: '#6f4219',
    veneerColor: '#f0c45c',
    inlayColor: '#f8e6b4',
    wrapColor: '#5e3518',
    wrapStyle: 'leather',
    collarColor: '#e5b84b',
    tipColor: '#3b82b6',
    leatherTipColor: '#3c2416',
    cost: 250,
  },
  {
    id: 'carbon-orange',
    name: 'Carbón Naranja',
    shaftColor: '#3c424c',
    buttColor: '#121418',
    woodDark: '#060709',
    pointColor: '#ff6a00',
    veneerColor: '#ff8f33',
    inlayColor: '#ff7a14',
    wrapColor: '#171a1f',
    wrapStyle: 'leather',
    collarColor: '#ea580c',
    tipColor: '#f97316',
    leatherTipColor: '#2a1d16',
    cost: 250,
  },
  {
    id: 'poseidon-trident',
    name: 'Tridente de Poseidón',
    style: 'trident',
    shaftColor: '#2393b0',
    buttColor: '#0e3c54',
    woodDark: '#051a26',
    pointColor: '#38f2ff',
    veneerColor: '#f5c856',
    inlayColor: '#7cf7ff',
    wrapColor: '#092a3d',
    wrapStyle: 'leather',
    collarColor: '#f5c856',
    tipColor: '#4ff6ff',
    leatherTipColor: '#0b7ea0',
    cost: 5000,
    specialOnly: true,
  },
];

export const SPECIAL_SETS: SpecialSet[] = [
  {
    id: 'special-atlantis',
    name: 'Atlántida de Poseidón',
    tagline: 'Edición Anime Mítica',
    description: 'Fondo de Atlántida · Tridente de Poseidón · Bolas Cristal Marino + VFX de agua',
    feltId: 'special-atlantis-table',
    cueId: 'poseidon-trident',
    ballSetId: 'crystal-water',
    cost: 5000,
    vfxTheme: 'water',
    accentColor: '#38f2ff',
  },
];

export const SHOP_SETS: ShopSet[] = [
  {
    id: 'set-urban',
    name: 'Set Urbano',
    description: 'Pizarra Grafito · Carbón Naranja · Perforadas',
    feltId: 'slate-obsidian',
    cueId: 'carbon-orange',
    ballSetId: 'swiss-holes',
    cost: 600,
  },
  {
    id: 'set-salon',
    name: 'Set Salón',
    description: 'Neón Burdeos · Obsidiana Oro · Plástico Brillante',
    feltId: 'burgundy-red',
    cueId: 'obsidian-gold',
    ballSetId: 'toy-plastic',
    cost: 600,
  },
  {
    id: 'set-club',
    name: 'Set Club',
    description: 'Zafiro Torneo · Esmeralda Pro · Madera Tallada',
    feltId: 'tournament-blue',
    cueId: 'club-teal',
    ballSetId: 'carved-wood',
    cost: 600,
  },
];

export const LEAGUES: League[] = [
  {
    id: 'rusty-corner',
    tier: 1,
    name: 'Bar El Rincón Oxidado',
    description: 'Mesa coja, tiza gastada y piso pegajoso',
    rivals: ['Borrachito de la esquina', 'El Loquito', 'El Tuercas'],
    aiSkill: 0.08,
    difficulty: 'easy',
    rewardCoins: 45,
    rewardXp: 65,
    accentColor: '#78716c',
    themeId: 'league-1-rusty',
    imageUrl: './bars/rusty-corner.jpg',
  },
  {
    id: 'last-round',
    tier: 2,
    name: 'Cantina La Última Ronda',
    description: 'Ventilador roto, cerveza tibia y humo espeso',
    rivals: ['Don Resaca', 'El Chato', 'Don Chucho'],
    aiSkill: 0.18,
    difficulty: 'easy',
    rewardCoins: 60,
    rewardXp: 85,
    accentColor: '#8d6e63',
    themeId: 'league-2-cantina',
    imageUrl: './bars/last-round.jpg',
  },
  {
    id: 'neighborhood-tasca',
    tier: 3,
    name: 'Tasca del Barrio',
    description: 'Parroquianos apostando el café de la tarde',
    rivals: ['El Fiado', 'Vecino Chismoso', 'El Flaco'],
    aiSkill: 0.28,
    difficulty: 'easy',
    rewardCoins: 80,
    rewardXp: 110,
    accentColor: '#a16207',
    themeId: 'league-3-tasca',
    imageUrl: './bars/neighborhood-tasca.jpg',
  },
  {
    id: 'clover-brewery',
    tier: 4,
    name: 'Cervecería El Trébol',
    description: 'Bar común con buena música y mesas decentes',
    rivals: ['El Birrero', 'DJ de Guardia', 'Sofía Bar'],
    aiSkill: 0.39,
    difficulty: 'medium',
    rewardCoins: 105,
    rewardXp: 135,
    accentColor: '#b45309',
    themeId: 'league-4-clover',
    imageUrl: './bars/clover-brewery.jpg',
  },
  {
    id: 'retro-hall',
    tier: 5,
    name: 'Salón Retro 89',
    description: 'Luces cálidas de neón y rivales con oficio',
    rivals: ['Pibe Arcade', 'Rey del Flipper', 'Nico Retro'],
    aiSkill: 0.5,
    difficulty: 'medium',
    rewardCoins: 135,
    rewardXp: 170,
    accentColor: '#16a34a',
    themeId: 'league-5-retro',
    imageUrl: './bars/retro-hall.jpg',
  },
  {
    id: 'city-open',
    tier: 6,
    name: 'Torneo Local de la Ciudad',
    description: 'Tu primera copa seria con público y árbitro',
    rivals: ['El Apadrinado', 'Taco de Hierro', 'Marcos Villa'],
    aiSkill: 0.62,
    difficulty: 'medium',
    rewardCoins: 170,
    rewardXp: 210,
    accentColor: '#0ea5e9',
    themeId: 'league-6-city',
    imageUrl: './bars/city-open.jpg',
  },
  {
    id: 'emerald-club',
    tier: 7,
    name: 'Club Privado Esmeralda',
    description: 'Paño profesional, silencio y presión real',
    rivals: ['Conde del Paño', 'Mano Fría', 'Valeria Cruz'],
    aiSkill: 0.73,
    difficulty: 'hard',
    rewardCoins: 215,
    rewardXp: 260,
    accentColor: '#10b981',
    themeId: 'league-7-emerald',
    imageUrl: './bars/emerald-club.jpg',
  },
  {
    id: 'regional-masters',
    tier: 8,
    name: 'Liga Regional de Maestros',
    description: 'Los mejores tacos de toda la región',
    rivals: ['El Cirujano', 'Tryhard Supremo', 'Maestro Kaito'],
    aiSkill: 0.83,
    difficulty: 'hard',
    rewardCoins: 270,
    rewardXp: 320,
    accentColor: '#cbd5e1',
    themeId: 'league-8-regional',
    imageUrl: './bars/regional-masters.jpg',
  },
  {
    id: 'national-cup',
    tier: 9,
    name: 'Campeonato Nacional',
    description: 'Cámaras, focos y margen de error mínimo',
    rivals: ['Farmeador de Aura', 'Sniper del 8', 'Elena Reyes'],
    aiSkill: 0.91,
    difficulty: 'hard',
    rewardCoins: 340,
    rewardXp: 390,
    accentColor: '#f5b800',
    themeId: 'league-9-national',
    imageUrl: './bars/national-cup.jpg',
  },
  {
    id: 'world-championship',
    tier: 10,
    name: 'Torneo Mundial Poolsito',
    description: 'La gran final ante la leyenda del billar',
    rivals: ['GOAT del Billar', 'Faker', 'Rey Arturo'],
    aiSkill: 0.96,
    difficulty: 'hard',
    rewardCoins: 500,
    rewardXp: 550,
    accentColor: '#38bdf8',
    themeId: 'league-10-world',
    imageUrl: './bars/world-championship.jpg',
  },
];

export const TOURNAMENT_WINS_REQUIRED = 3;
export const TOURNAMENT_ROUND_LABELS = ['Cuartos', 'Semifinal', 'Final'] as const;

export const REWARDS = {
  winVsEasy: { coins: 40, xp: 60 },
  winVsMedium: { coins: 75, xp: 110 },
  winVsHard: { coins: 120, xp: 180 },
  winLocal: { coins: 35, xp: 50 },
  lossMatch: { coins: 15, xp: 25 },
  perBallPocketed: { coins: 5, xp: 8 },
};
