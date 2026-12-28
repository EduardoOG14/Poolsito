import type {
  Ball,
  BallGroup,
  GameMode,
  PlayerIndex,
  PlayerState,
  ShotTelemetry,
  TurnOutcome,
} from './types.ts';

export function getBallGroup(ballId: number): BallGroup | null {
  if (ballId >= 1 && ballId <= 7) return 'solid';
  if (ballId >= 9 && ballId <= 15) return 'stripe';
  return null;
}

export function countRemainingInGroup(balls: Ball[], group: BallGroup): number {
  let count = 0;
  for (const b of balls) {
    if (b.pocketed) continue;
    if (getBallGroup(b.id) === group) count++;
  }
  return count;
}

export function isOnEightBall(balls: Ball[], playerGroup: BallGroup | null): boolean {
  if (!playerGroup) return false;
  return countRemainingInGroup(balls, playerGroup) === 0;
}

/**
 * Evaluates standard casual 8-ball rules after all balls come to rest.
 */
export function evaluateTurn(
  mode: GameMode,
  currentTurn: PlayerIndex,
  players: [PlayerState, PlayerState],
  balls: Ball[],
  telemetry: ShotTelemetry,
  isBreakShot: boolean,
): TurnOutcome {
  const opponent: PlayerIndex = currentTurn === 0 ? 1 : 0;
  const currentPlayer = players[currentTurn];
  const eightPocketed = telemetry.pocketedBallIds.includes(8);
  const objectBallsPocketed = telemetry.pocketedBallIds.filter((id) => id !== 8);

  // Practice mode never switches turns or ends with a foul loss
  if (mode === 'practice') {
    const msg = telemetry.cueBallPocketed
      ? 'Blanca entronerada. Colócala donde quieras.'
      : objectBallsPocketed.length > 0
        ? `¡Bien! Entroneraste ${objectBallsPocketed.length} bola${objectBallsPocketed.length > 1 ? 's' : ''}.`
        : eightPocketed
          ? 'Bola 8 entronerada en práctica.'
          : 'Turno de práctica.';
    return {
      nextTurn: 0,
      ballInHand: telemetry.cueBallPocketed,
      foul: telemetry.cueBallPocketed,
      foulReason: telemetry.cueBallPocketed ? 'Blanca entronerada' : null,
      winner: eightPocketed && balls.filter((b) => b.id > 0 && !b.pocketed).length === 0 ? 0 : null,
      winReason: eightPocketed ? '¡Mesa despejada!' : null,
      scoredOwnBall: objectBallsPocketed.length > 0,
      message: msg,
    };
  }

  // Determine remaining balls in player's group BEFORE this shot
  const ownGroup = currentPlayer.group;
  const hadRemainingBefore =
    ownGroup !== null
      ? balls.some(
          (b) =>
            getBallGroup(b.id) === ownGroup &&
            (!b.pocketed || telemetry.pocketedBallIds.includes(b.id)),
        )
      : true;

  // Detect foul conditions
  let foul = false;
  let foulReason: string | null = null;

  if (telemetry.cueBallPocketed) {
    foul = true;
    foulReason = 'Falta: bola blanca entronerada';
  } else if (telemetry.firstContactBallId === null) {
    foul = true;
    foulReason = 'Falta: no se golpeó ninguna bola';
  } else if (!isBreakShot) {
    const firstGroup = getBallGroup(telemetry.firstContactBallId);
    if (ownGroup !== null) {
      if (hadRemainingBefore && firstGroup !== ownGroup) {
        foul = true;
        foulReason = 'Falta: golpeaste una bola contraria';
      } else if (!hadRemainingBefore && telemetry.firstContactBallId !== 8) {
        foul = true;
        foulReason = 'Falta: debías golpear la bola 8';
      }
    } else if (telemetry.firstContactBallId === 8) {
      foul = true;
      foulReason = 'Falta: mesa abierta, no puedes golpear la 8 primero';
    }
  }

  if (!foul && objectBallsPocketed.length === 0 && !eightPocketed && !telemetry.cushionContactAfterFirstHit) {
    foul = true;
    foulReason = 'Falta: ninguna bola tocó banda tras el contacto';
  }

  // Handle 8-ball pocketed
  if (eightPocketed) {
    if (isBreakShot) {
      // Friendly rule: 8-ball on break with foul loses; otherwise re-spot would be complex, win on clean break
      if (foul) {
        return {
          nextTurn: opponent,
          ballInHand: false,
          foul: true,
          foulReason,
          winner: opponent,
          winReason: 'Falta al entronerar la bola 8 en el saque',
          scoredOwnBall: false,
          message: `¡${players[opponent].name} gana!`,
        };
      }
      return {
        nextTurn: currentTurn,
        ballInHand: false,
        foul: false,
        foulReason: null,
        winner: currentTurn,
        winReason: '¡Bola 8 limpia en el saque!',
        scoredOwnBall: true,
        message: `¡${currentPlayer.name} gana!`,
      };
    }

    const canWinOnEight = ownGroup !== null && !hadRemainingBefore && !foul;
    if (canWinOnEight) {
      return {
        nextTurn: currentTurn,
        ballInHand: false,
        foul: false,
        foulReason: null,
        winner: currentTurn,
        winReason: '¡Bola 8 entronerada legalmente!',
        scoredOwnBall: true,
        message: `¡${currentPlayer.name} gana la partida!`,
      };
    }

    const reason = foul
      ? 'Falta al entronerar la bola 8'
      : 'Bola 8 entronerada antes de tiempo';
    return {
      nextTurn: opponent,
      ballInHand: false,
      foul: true,
      foulReason: reason,
      winner: opponent,
      winReason: reason,
      scoredOwnBall: false,
      message: `¡${players[opponent].name} gana! ${reason}.`,
    };
  }

  // Group assignment on first legal pocket after break (open table)
  let assignedGroup: TurnOutcome['assignedGroup'] | undefined;
  let effectiveOwnGroup = ownGroup;

  if (!foul && !isBreakShot && ownGroup === null && objectBallsPocketed.length > 0) {
    const firstPocketedGroup = getBallGroup(objectBallsPocketed[0]);
    if (firstPocketedGroup) {
      assignedGroup = { player: currentTurn, group: firstPocketedGroup };
      effectiveOwnGroup = firstPocketedGroup;
    }
  }

  const scoredOwnBall =
    !foul &&
    objectBallsPocketed.some((id) => {
      if (isBreakShot) return true;
      return effectiveOwnGroup !== null && getBallGroup(id) === effectiveOwnGroup;
    });

  if (foul) {
    return {
      nextTurn: opponent,
      ballInHand: true,
      foul: true,
      foulReason,
      winner: null,
      winReason: null,
      assignedGroup,
      scoredOwnBall: false,
      message: `${foulReason}. Bola en mano para ${players[opponent].name}.`,
    };
  }

  if (scoredOwnBall) {
    const label =
      assignedGroup !== undefined
        ? assignedGroup.group === 'solid'
          ? `¡${currentPlayer.name} juega con Lisas (1–7)!`
          : `¡${currentPlayer.name} juega con Rayadas (9–15)!`
        : `¡Buen tiro! Sigue ${currentPlayer.name}.`;
    return {
      nextTurn: currentTurn,
      ballInHand: false,
      foul: false,
      foulReason: null,
      winner: null,
      winReason: null,
      assignedGroup,
      scoredOwnBall: true,
      message: label,
    };
  }

  return {
    nextTurn: opponent,
    ballInHand: false,
    foul: false,
    foulReason: null,
    winner: null,
    winReason: null,
    assignedGroup,
    scoredOwnBall: false,
    message: `Turno de ${players[opponent].name}.`,
  };
}
