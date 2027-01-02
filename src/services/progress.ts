import {
  BALL_SKINS,
  CUE_SKINS,
  FELT_THEMES,
  LEAGUES,
  REWARDS,
  SHOP_SETS,
  SPECIAL_SETS,
  TOURNAMENT_WINS_REQUIRED,
} from '../core/constants.ts';
import type {
  AIDifficulty,
  BallSkin,
  BallSkinId,
  CueSkin,
  CueSkinId,
  FeltTheme,
  FeltThemeId,
  GameMode,
  GameSettings,
  League,
  MatchResult,
  PlayerIndex,
  ProgressData,
  ShopSetId,
  SpecialSetId,
} from '../core/types.ts';

const STORAGE_KEY = 'pool8ball_progress_v1';

/**
 * Adapter interface reserved for Phase 3 (Supabase / Firebase cross-save).
 * Keeping this boundary now allows swapping in cloud sync without touching game code.
 */
export interface CloudSyncAdapter {
  pull(): Promise<ProgressData | null>;
  push(data: ProgressData): Promise<void>;
}

export function xpForNextLevel(level: number): number {
  return 100 + (level - 1) * 75;
}

function createDefaultProgress(): ProgressData {
  return {
    version: 1,
    playerName: 'Jugador 1',
    xp: 0,
    level: 1,
    coins: 60,
    wins: 0,
    losses: 0,
    currentStreak: 0,
    bestStreak: 0,
    ballsPocketed: 0,
    matchesPlayed: 0,
    selectedFelt: 'classic-green',
    unlockedFelts: ['classic-green'],
    selectedCue: 'classic-maple',
    unlockedCues: ['classic-maple'],
    selectedBallSet: 'vintage-cream',
    unlockedBallSets: ['vintage-cream'],
    highestUnlockedLeague: 1,
    leagueWins: {},
    leagueTournamentProgress: {},
    settings: {
      muted: false,
      haptics: true,
      aimGuideMode: 'full',
    },
    history: [],
    updatedAt: Date.now(),
  };
}

export class ProgressStore {
  private data: ProgressData;

  constructor() {
    this.data = this.load();
  }

  public getData(): ProgressData {
    return this.data;
  }

  public getSelectedTheme(): FeltTheme {
    return (
      FELT_THEMES.find((t) => t.id === this.data.selectedFelt) ?? FELT_THEMES[0]
    );
  }

  public getSelectedCue(): CueSkin {
    return (
      CUE_SKINS.find((c) => c.id === this.data.selectedCue) ?? CUE_SKINS[0]
    );
  }

  public getSelectedBallSkin(): BallSkin {
    return (
      BALL_SKINS.find((b) => b.id === this.data.selectedBallSet) ?? BALL_SKINS[0]
    );
  }

  public selectOrUnlockBallSkin(id: BallSkinId): { ok: boolean; reason?: string } {
    const skin = BALL_SKINS.find((b) => b.id === id);
    if (!skin) return { ok: false, reason: 'Juego de bolas no encontrado' };

    if (this.data.unlockedBallSets.includes(id)) {
      this.data.selectedBallSet = id;
      this.save();
      return { ok: true };
    }

    if (this.data.coins < skin.cost) {
      return { ok: false, reason: `Necesitas ${skin.cost} monedas` };
    }

    this.data.coins -= skin.cost;
    this.data.unlockedBallSets.push(id);
    this.data.selectedBallSet = id;
    this.save();
    return { ok: true };
  }

  public getShopSetPrice(id: ShopSetId): { price: number; original: number; missingCount: number } {
    const set = SHOP_SETS.find((s) => s.id === id);
    if (!set) return { price: 0, original: 0, missingCount: 0 };

    const missingFelt = !this.data.unlockedFelts.includes(set.feltId);
    const missingCue = !this.data.unlockedCues.includes(set.cueId);
    const missingBall = !this.data.unlockedBallSets.includes(set.ballSetId);
    const missingCount = Number(missingFelt) + Number(missingCue) + Number(missingBall);
    if (missingCount === 0) return { price: 0, original: 0, missingCount: 0 };

    const feltCost = missingFelt ? (FELT_THEMES.find((t) => t.id === set.feltId)?.cost ?? 250) : 0;
    const cueCost = missingCue ? (CUE_SKINS.find((c) => c.id === set.cueId)?.cost ?? 250) : 0;
    const ballCost = missingBall ? (BALL_SKINS.find((b) => b.id === set.ballSetId)?.cost ?? 250) : 0;
    const original = feltCost + cueCost + ballCost;
    const price = missingCount === 3 ? set.cost : Math.round(original * 0.8);
    return { price, original, missingCount };
  }

  public buyShopSet(id: ShopSetId): { ok: boolean; reason?: string; price?: number } {
    const set = SHOP_SETS.find((s) => s.id === id);
    if (!set) return { ok: false, reason: 'Set no encontrado' };

    const { price, missingCount } = this.getShopSetPrice(id);
    if (missingCount === 0) {
      this.data.selectedFelt = set.feltId;
      this.data.selectedCue = set.cueId;
      this.data.selectedBallSet = set.ballSetId;
      this.save();
      return { ok: true, price: 0 };
    }

    if (this.data.coins < price) {
      return { ok: false, reason: `Necesitas ${price} monedas` };
    }

    this.data.coins -= price;
    if (!this.data.unlockedFelts.includes(set.feltId)) {
      this.data.unlockedFelts.push(set.feltId);
    }
    if (!this.data.unlockedCues.includes(set.cueId)) {
      this.data.unlockedCues.push(set.cueId);
    }
    if (!this.data.unlockedBallSets.includes(set.ballSetId)) {
      this.data.unlockedBallSets.push(set.ballSetId);
    }
    this.data.selectedFelt = set.feltId;
    this.data.selectedCue = set.cueId;
    this.data.selectedBallSet = set.ballSetId;
    this.save();
    return { ok: true, price };
  }

  public isSpecialSetOwned(id: SpecialSetId): boolean {
    const set = SPECIAL_SETS.find((s) => s.id === id);
    if (!set) return false;
    return (
      this.data.unlockedFelts.includes(set.feltId) &&
      this.data.unlockedCues.includes(set.cueId) &&
      this.data.unlockedBallSets.includes(set.ballSetId)
    );
  }

  public buySpecialSet(id: SpecialSetId): { ok: boolean; reason?: string } {
    const set = SPECIAL_SETS.find((s) => s.id === id);
    if (!set) return { ok: false, reason: 'Especial no encontrado' };

    if (this.isSpecialSetOwned(id)) {
      this.data.selectedFelt = set.feltId;
      this.data.selectedCue = set.cueId;
      this.data.selectedBallSet = set.ballSetId;
      this.save();
      return { ok: true };
    }

    if (this.data.coins < set.cost) {
      return { ok: false, reason: `Necesitas ${set.cost} monedas` };
    }

    this.data.coins -= set.cost;
    if (!this.data.unlockedFelts.includes(set.feltId)) {
      this.data.unlockedFelts.push(set.feltId);
    }
    if (!this.data.unlockedCues.includes(set.cueId)) {
      this.data.unlockedCues.push(set.cueId);
    }
    if (!this.data.unlockedBallSets.includes(set.ballSetId)) {
      this.data.unlockedBallSets.push(set.ballSetId);
    }
    this.data.selectedFelt = set.feltId;
    this.data.selectedCue = set.cueId;
    this.data.selectedBallSet = set.ballSetId;
    this.save();
    return { ok: true };
  }

  public getSettings(): GameSettings {
    return this.data.settings;
  }

  public updateSettings(patch: Partial<GameSettings>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
  }

  public selectOrUnlockCue(id: CueSkinId): { ok: boolean; reason?: string } {
    const cue = CUE_SKINS.find((c) => c.id === id);
    if (!cue) return { ok: false, reason: 'Taco no encontrado' };

    if (this.data.unlockedCues.includes(id)) {
      this.data.selectedCue = id;
      this.save();
      return { ok: true };
    }

    if (this.data.coins < cue.cost) {
      return { ok: false, reason: `Necesitas ${cue.cost} monedas` };
    }

    this.data.coins -= cue.cost;
    this.data.unlockedCues.push(id);
    this.data.selectedCue = id;
    this.save();
    return { ok: true };
  }

  public setPlayerName(name: string): void {
    const clean = name.trim().slice(0, 18);
    if (!clean) return;
    this.data.playerName = clean;
    this.save();
  }

  public selectOrUnlockFelt(id: FeltThemeId): { ok: boolean; reason?: string } {
    const theme = FELT_THEMES.find((t) => t.id === id);
    if (!theme) return { ok: false, reason: 'Tema no encontrado' };

    if (this.data.unlockedFelts.includes(id)) {
      this.data.selectedFelt = id;
      this.save();
      return { ok: true };
    }

    if (theme.unlockLeagueTier !== undefined) {
      return {
        ok: false,
        reason: `Gana el torneo de la Liga ${theme.unlockLeagueTier} para desbloquearla`,
      };
    }

    if (this.data.coins < theme.cost) {
      return { ok: false, reason: `Necesitas ${theme.cost} monedas` };
    }

    this.data.coins -= theme.cost;
    this.data.unlockedFelts.push(id);
    this.data.selectedFelt = id;
    this.save();
    return { ok: true };
  }

  public getLeagueRound(leagueId: string): number {
    const val = this.data.leagueTournamentProgress[leagueId] ?? 0;
    return Math.max(0, Math.min(TOURNAMENT_WINS_REQUIRED - 1, Math.floor(val)));
  }

  public recordMatch(
    mode: GameMode,
    winner: PlayerIndex,
    winReason: string,
    shotsTaken: number,
    ballsPocketedByPlayer: number,
    difficulty?: AIDifficulty,
    league?: League | null,
  ): {
    coinsEarned: number;
    xpEarned: number;
    leveledUp: boolean;
    unlockedLeagueName?: string;
    unlockedTableName?: string;
    tournamentWon?: boolean;
    tournamentEliminated?: boolean;
    nextRound?: number;
  } {
    const isPractice = mode === 'practice';
    if (isPractice) {
      const xpEarned = ballsPocketedByPlayer * REWARDS.perBallPocketed.xp;
      const coinsEarned = ballsPocketedByPlayer * REWARDS.perBallPocketed.coins;
      this.data.ballsPocketed += ballsPocketedByPlayer;
      const leveledUp = this.addRewards(coinsEarned, xpEarned);
      this.save();
      return { coinsEarned, xpEarned, leveledUp };
    }

    const playerWon = winner === 0;
    let base = REWARDS.lossMatch;
    let unlockedLeagueName: string | undefined;
    let unlockedTableName: string | undefined;
    let tournamentWon = false;
    let tournamentEliminated = false;
    let nextRound: number | undefined;

    if (playerWon) {
      if (mode === 'local') {
        base = REWARDS.winLocal;
      } else if (league) {
        const curWins = this.getLeagueRound(league.id);
        const newWins = curWins + 1;
        if (newWins >= TOURNAMENT_WINS_REQUIRED) {
          // Won all 3 consecutive matches -> League tournament conquered!
          tournamentWon = true;
          this.data.leagueTournamentProgress[league.id] = 0;
          this.data.leagueWins[league.id] =
            (this.data.leagueWins[league.id] ?? 0) + 1;
          base = { coins: league.rewardCoins, xp: league.rewardXp };

          // Unlock this league's unique thematic table for Local 2P & Practice!
          if (!this.data.unlockedFelts.includes(league.themeId)) {
            this.data.unlockedFelts.push(league.themeId);
            const tableTheme = FELT_THEMES.find((t) => t.id === league.themeId);
            if (tableTheme) unlockedTableName = tableTheme.name;
          }

          if (
            league.tier >= this.data.highestUnlockedLeague &&
            league.tier < LEAGUES.length
          ) {
            this.data.highestUnlockedLeague = league.tier + 1;
            const next = LEAGUES.find((l) => l.tier === league.tier + 1);
            if (next) unlockedLeagueName = next.name;
          }
        } else {
          // Advance to next consecutive round inside this league's tournament
          this.data.leagueTournamentProgress[league.id] = newWins;
          nextRound = newWins;
          const mult = newWins === 1 ? 0.35 : 0.45;
          base = {
            coins: Math.round(league.rewardCoins * mult),
            xp: Math.round(league.rewardXp * mult),
          };
        }
      } else if (difficulty === 'easy') {
        base = REWARDS.winVsEasy;
      } else if (difficulty === 'hard') {
        base = REWARDS.winVsHard;
      } else {
        base = REWARDS.winVsMedium;
      }
    } else if (league) {
      // Any loss eliminates the player from the active 3-win tournament run
      this.data.leagueTournamentProgress[league.id] = 0;
      tournamentEliminated = true;
    }

    const coinsEarned =
      base.coins + ballsPocketedByPlayer * REWARDS.perBallPocketed.coins;
    const xpEarned =
      base.xp + ballsPocketedByPlayer * REWARDS.perBallPocketed.xp;

    this.data.matchesPlayed += 1;
    this.data.ballsPocketed += ballsPocketedByPlayer;

    if (playerWon) {
      this.data.wins += 1;
      this.data.currentStreak += 1;
      if (this.data.currentStreak > this.data.bestStreak) {
        this.data.bestStreak = this.data.currentStreak;
      }
    } else {
      this.data.losses += 1;
      this.data.currentStreak = 0;
    }

    const result: MatchResult = {
      mode,
      difficulty,
      leagueId: league?.id,
      winner,
      winReason,
      shotsTaken,
      ballsPocketed: ballsPocketedByPlayer,
      timestamp: Date.now(),
    };
    this.data.history = [result, ...this.data.history].slice(0, 20);

    const leveledUp = this.addRewards(coinsEarned, xpEarned);
    this.save();
    return {
      coinsEarned,
      xpEarned,
      leveledUp,
      unlockedLeagueName,
      unlockedTableName,
      tournamentWon,
      tournamentEliminated,
      nextRound,
    };
  }

  public reset(): void {
    this.data = createDefaultProgress();
    this.save();
  }

  private addRewards(coins: number, xp: number): boolean {
    this.data.coins += coins;
    this.data.xp += xp;

    let leveledUp = false;
    while (this.data.xp >= xpForNextLevel(this.data.level)) {
      this.data.xp -= xpForNextLevel(this.data.level);
      this.data.level += 1;
      this.data.coins += 25; // Bonus for leveling up
      leveledUp = true;
    }
    return leveledUp;
  }

  private load(): ProgressData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultProgress();
      const parsed = JSON.parse(raw) as Partial<ProgressData>;
      const defaults = createDefaultProgress();
      const unlockedFelts: FeltThemeId[] =
        Array.isArray(parsed.unlockedFelts) && parsed.unlockedFelts.length > 0
          ? [...parsed.unlockedFelts]
          : ['classic-green'];
      const leagueWins: Record<string, number> =
        parsed.leagueWins && typeof parsed.leagueWins === 'object'
          ? parsed.leagueWins
          : {};
      // Retroactively unlock thematic tables for any leagues already conquered
      for (const lg of LEAGUES) {
        if ((leagueWins[lg.id] ?? 0) > 0 && !unlockedFelts.includes(lg.themeId)) {
          unlockedFelts.push(lg.themeId);
        }
      }

      const validBallIds = new Set(BALL_SKINS.map((b) => b.id));
      const unlockedBallSets: BallSkinId[] = Array.isArray(parsed.unlockedBallSets)
        ? parsed.unlockedBallSets.filter((id): id is BallSkinId => validBallIds.has(id))
        : [];
      if (!unlockedBallSets.includes('vintage-cream')) {
        unlockedBallSets.unshift('vintage-cream');
      }
      const selectedBallSet: BallSkinId =
        parsed.selectedBallSet && validBallIds.has(parsed.selectedBallSet)
          ? parsed.selectedBallSet
          : 'vintage-cream';

      return {
        ...defaults,
        ...parsed,
        unlockedFelts,
        unlockedCues:
          Array.isArray(parsed.unlockedCues) && parsed.unlockedCues.length > 0
            ? parsed.unlockedCues
            : ['classic-maple'],
        unlockedBallSets,
        selectedBallSet,
        highestUnlockedLeague:
          typeof parsed.highestUnlockedLeague === 'number' &&
          parsed.highestUnlockedLeague >= 1
            ? Math.min(LEAGUES.length, Math.floor(parsed.highestUnlockedLeague))
            : 1,
        leagueWins,
        leagueTournamentProgress:
          parsed.leagueTournamentProgress &&
          typeof parsed.leagueTournamentProgress === 'object'
            ? parsed.leagueTournamentProgress
            : {},
        settings: {
          ...defaults.settings,
          ...(parsed.settings ?? {}),
        },
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
      };
    } catch {
      return createDefaultProgress();
    }
  }

  private save(): void {
    this.data.updatedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Storage unavailable (private mode or quota)
    }
  }
}
