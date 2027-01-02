export type BallGroup = 'solid' | 'stripe';
export type GameMode = 'vs-ai' | 'local' | 'practice';
export type AIDifficulty = 'easy' | 'medium' | 'hard';
export type PlayerIndex = 0 | 1 | 2 | 3;

export type GamePhase =
  | 'menu'
  | 'aiming'
  | 'ball-in-hand'
  | 'simulating'
  | 'ai-thinking'
  | 'game-over';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Ball {
  id: number; // 0 = cue ball, 1..7 = solids, 8 = eight ball, 9..15 = stripes
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Top/back spin along shot direction (-1..1 scale, decaying over time) */
  spinY: number;
  /** Left/right English spin (-1..1 scale, affects cushion rebound) */
  spinX: number;
  radius: number;
  pocketed: boolean;
  /** Pocket drop progress (0..1) purely for smooth fall-in animation */
  pocketAnim: number;
  pocketTarget?: Vec2;
  pocketStartPos?: Vec2;
  pocketEntryVel?: Vec2;
  pocketId?: number;
  pocketedBy?: PlayerIndex;
  /** Strictly increasing sequence number marking the exact order pocketed */
  pocketOrder?: number;
  color: string;
  isStripe: boolean;
  /** 3D unit quaternion [w, x, y, z] for realistic rolling & spin animation */
  quat: [number, number, number, number];
}

export interface Pocket {
  id: number;
  x: number;
  y: number;
  radius: number;
  /** Slightly larger visual opening radius for the dark hole mask */
  visualRadius: number;
  kind: 'corner' | 'side';
}

export interface CushionSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Outward-facing normal pointing into the playing surface (optional hint) */
  kind: 'rail' | 'jaw';
}

export interface CushionRailPoly {
  /** Closed polygon vertices for rendering beveled cushions exact to physics */
  points: Vec2[];
  /** Edge facing the playing surface (drawn with brighter bevel highlight) */
  facingStart: Vec2;
  facingEnd: Vec2;
}

export interface TableConfig {
  /** Logical playing surface width (inside the cushions) */
  playWidth: number;
  /** Logical playing surface height (inside the cushions) */
  playHeight: number;
  /** Outer wooden rail thickness */
  railWidth: number;
  /** Standard ball radius */
  ballRadius: number;
  /** X position of the head string line (for break placement) */
  headStringX: number;
  /** Foot spot where the apex ball of the rack is placed */
  footSpot: Vec2;
  /** Head spot where the cue ball starts */
  headSpot: Vec2;
  pockets: Pocket[];
  cushions: CushionSegment[];
  railPolys: CushionRailPoly[];
}

export interface SpinInput {
  /** Horizontal English (-1 = left, +1 = right) */
  x: number;
  /** Vertical Follow/Draw (-1 = draw/backspin, +1 = follow/topspin) */
  y: number;
}

export interface ShotEvent {
  type: 'ball-ball' | 'cushion' | 'pocket' | 'cue';
  intensity: number; // 0..1
  x?: number;
  y?: number;
  ballId?: number;
  otherBallId?: number;
  pocketId?: number;
}

export interface ShotTelemetry {
  firstContactBallId: number | null;
  pocketedBallIds: number[];
  cushionContactAfterFirstHit: boolean;
  anyCushionHit: boolean;
  cueBallPocketed: boolean;
}

export interface PlayerState {
  name: string;
  group: BallGroup | null;
  isAI: boolean;
  /** Team assignment for 4-player 2v2 local mode (0 = Team A, 1 = Team B) */
  team?: 0 | 1;
  /** Point score used in 3-player free-for-all local mode */
  score?: number;
}

export interface TurnOutcome {
  nextTurn: PlayerIndex;
  ballInHand: boolean;
  foul: boolean;
  foulReason: string | null;
  winner: PlayerIndex | null;
  winReason: string | null;
  assignedGroup?: {
    player: PlayerIndex;
    group: BallGroup;
  };
  scoredOwnBall: boolean;
  /** True in 3-player mode if the 8-ball was sunk early and must be respotted */
  respotEight?: boolean;
  message: string;
}

export interface AimGuide {
  hitPoint: Vec2 | null;
  ghostCenter: Vec2 | null;
  targetBallId: number | null;
  objectDir: Vec2 | null;
  cueDeflectDir: Vec2 | null;
  rayEnd: Vec2;
}

export interface League {
  id: string;
  tier: number; // 1..10
  name: string;
  description: string;
  /** 3 consecutive challengers: [Cuartos (1/3), Semifinal (2/3), Final (3/3)] */
  rivals: [string, string, string];
  /** Smooth base AI skill factor from 0 (dive-bar rookie) to 1 (world champion) */
  aiSkill: number;
  /** Derived coarse difficulty for backwards compatibility with history logs */
  difficulty: AIDifficulty;
  rewardCoins: number;
  rewardXp: number;
  /** Accent hex color evolving from rusty iron -> bronze -> silver -> gold -> diamond */
  accentColor: string;
  /** Unique thematic table rendered in this league and unlocked upon winning its tournament */
  themeId: FeltThemeId;
  /** Illustrated venue backdrop image bundled in public/bars/ */
  imageUrl: string;
}

export interface MatchResult {
  mode: GameMode;
  difficulty?: AIDifficulty;
  leagueId?: string;
  winner: PlayerIndex;
  winReason: string;
  shotsTaken: number;
  ballsPocketed: number;
  timestamp: number;
}

export type CueSkinId =
  | 'classic-maple'
  | 'club-teal'
  | 'obsidian-gold'
  | 'carbon-orange'
  | 'poseidon-trident';
export type BallSkinId =
  | 'vintage-cream'
  | 'carved-wood'
  | 'swiss-holes'
  | 'toy-plastic'
  | 'crystal-water';
export type ShopSetId = 'set-urban' | 'set-salon' | 'set-club';
export type SpecialSetId = 'special-atlantis';
export type AimGuideMode = 'full' | 'short' | 'off';

export interface ShopSet {
  id: ShopSetId;
  name: string;
  description: string;
  feltId: FeltThemeId;
  cueId: CueSkinId;
  ballSetId: BallSkinId;
  /** Bundle price when none of the 3 items are owned yet */
  cost: number;
}

export interface SpecialSet {
  id: SpecialSetId;
  name: string;
  tagline: string;
  description: string;
  feltId: FeltThemeId;
  cueId: CueSkinId;
  ballSetId: BallSkinId;
  cost: number;
  vfxTheme: 'water';
  accentColor: string;
}

export interface BallSkin {
  id: BallSkinId;
  name: string;
  description: string;
  /** Rendering style: classic resin balls, carved wood, perforated holed, glossy plastic, or water-filled crystal */
  style?: 'classic' | 'wood' | 'holed' | 'plastic' | 'water-crystal';
  /** Base resin color for white/stripe caps and cue ball */
  baseColor: string;
  /** Pro-Cup spin dots on the cue ball */
  cueDotColor: string;
  /** Color override for ball IDs 0..15 */
  colors: Record<number, string>;
  cost: number;
  /** If true, exclusive to TIENDA -> ESPECIALES (never listed individually in Bolas) */
  specialOnly?: boolean;
}

export interface CueSkin {
  id: CueSkinId;
  name: string;
  style?: 'classic' | 'trident';
  shaftColor: string;
  buttColor: string;
  woodDark: string;
  pointColor: string;
  veneerColor: string;
  inlayColor: string;
  wrapColor: string;
  wrapStyle: 'linen' | 'leather';
  collarColor: string;
  tipColor: string;
  leatherTipColor: string;
  cost: number;
  /** If true, exclusive to TIENDA -> ESPECIALES (never listed individually in Palos) */
  specialOnly?: boolean;
}

export interface GameSettings {
  muted: boolean;
  haptics: boolean;
  aimGuideMode: AimGuideMode;
}

export interface ProgressData {
  version: number;
  playerName: string;
  xp: number;
  level: number;
  coins: number;
  wins: number;
  losses: number;
  currentStreak: number;
  bestStreak: number;
  ballsPocketed: number;
  matchesPlayed: number;
  selectedFelt: FeltThemeId;
  unlockedFelts: FeltThemeId[];
  selectedCue: CueSkinId;
  unlockedCues: CueSkinId[];
  selectedBallSet: BallSkinId;
  unlockedBallSets: BallSkinId[];
  highestUnlockedLeague: number; // 1..10
  leagueWins: Record<string, number>;
  /** Current consecutive win count inside each league tournament (0..2) */
  leagueTournamentProgress: Record<string, number>;
  settings: GameSettings;
  history: MatchResult[];
  updatedAt: number;
}

export type TableWearStyle = 'clean' | 'worn' | 'ruined' | 'neon' | 'luxury' | 'atlantis';

export type FeltThemeId =
  | 'classic-green'
  | 'tournament-blue'
  | 'burgundy-red'
  | 'slate-obsidian'
  | 'special-atlantis-table'
  | 'league-1-rusty'
  | 'league-2-cantina'
  | 'league-3-tasca'
  | 'league-4-clover'
  | 'league-5-retro'
  | 'league-6-city'
  | 'league-7-emerald'
  | 'league-8-regional'
  | 'league-9-national'
  | 'league-10-world';

export interface FeltTheme {
  id: FeltThemeId;
  name: string;
  feltMain: string;
  feltLight: string;
  feltDark: string;
  railWood: string;
  railWoodHighlight: string;
  railBorder: string;
  trimAccent: string;
  cushionMain: string;
  cushionBevel: string;
  pocketMetal: string;
  lampTint: string;
  cost: number;
  /** Optional procedural wear/atmosphere overlay */
  wearStyle?: TableWearStyle;
  /** If set, this table is unlocked by winning the corresponding league tournament */
  unlockLeagueTier?: number;
  /** If true, exclusive to TIENDA -> ESPECIALES (never listed individually in Mesas) */
  specialOnly?: boolean;
}
