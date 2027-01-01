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
 * Evaluates casual 8-ball rules for 2 players (1v1), 3 players (free-for-all points),
 * and 4 players (2v2 alternating teams) after all balls come to rest.
 */
export function evaluateTurn(
  mode: GameMode,
  currentTurn: PlayerIndex,
  players: PlayerState[],
  balls: Ball[],
  telemetry: ShotTelemetry,
  isBreakShot: boolean,
): TurnOutcome {
  const playerCount = players.length;
  const nextPlayerIdx = ((currentTurn + 1) % playerCount) as PlayerIndex;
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

  // === 3-Player Free-For-All Mode (Points per ball + 8-ball worth +3 to finish) ===
  if (mode === 'local' && playerCount === 3) {
    const remainingObjects = balls.some(
      (b) => b.id > 0 && b.id !== 8 && !b.pocketed,
    );
    let foul = false;
    let foulReason: string | null = null;

    if (telemetry.cueBallPocketed) {
      foul = true;
      foulReason = 'Falta: bola blanca entronerada';
    } else if (telemetry.firstContactBallId === null) {
      foul = true;
      foulReason = 'Falta: no se golpeó ninguna bola';
    } else if (remainingObjects && telemetry.firstContactBallId === 8) {
      foul = true;
      foulReason = 'Falta: aún quedan bolas, no puedes golpear la 8 primero';
    }

    if (
      !foul &&
      objectBallsPocketed.length === 0 &&
      !eightPocketed &&
      !telemetry.cushionContactAfterFirstHit
    ) {
      foul = true;
      foulReason = 'Falta: ninguna bola tocó banda tras el contacto';
    }

    // Early 8-ball: respot cleanly and pass turn with ball-in-hand (keeps 3P fun!)
    if (eightPocketed && (remainingObjects || foul)) {
      const reason = remainingObjects
        ? 'Falta: bola 8 entronerada antes de tiempo (recolocada)'
        : `${foulReason ?? 'Falta'} en la bola 8 (recolocada)`;
      return {
        nextTurn: nextPlayerIdx,
        ballInHand: true,
        foul: true,
        foulReason: reason,
        winner: null,
        winReason: null,
        scoredOwnBall: false,
        respotEight: true,
        message: `${reason}. Bola en mano para ${players[nextPlayerIdx].name}.`,
      };
    }

    // Legal 8-ball finish: +3 bonus points, highest score wins (tie goes to shooter!)
    if (eightPocketed && !remainingObjects && !foul) {
      let bestIdx: PlayerIndex = currentTurn;
      let bestScore = (currentPlayer.score ?? 0) + 3;
      for (let i = 0; i < players.length; i++) {
        if (i === currentTurn) continue;
        const sc = players[i].score ?? 0;
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i as PlayerIndex;
        }
      }
      return {
        nextTurn: currentTurn,
        ballInHand: false,
        foul: false,
        foulReason: null,
        winner: bestIdx,
        winReason: `¡Final por puntos! (${bestScore} pts)`,
        scoredOwnBall: true,
        message: `¡${players[bestIdx].name} gana con ${bestScore} pts!`,
      };
    }

    if (foul) {
      return {
        nextTurn: nextPlayerIdx,
        ballInHand: true,
        foul: true,
        foulReason,
        winner: null,
        winReason: null,
        scoredOwnBall: false,
        message: `${foulReason}. Bola en mano para ${players[nextPlayerIdx].name}.`,
      };
    }

    if (objectBallsPocketed.length > 0) {
      return {
        nextTurn: currentTurn,
        ballInHand: false,
        foul: false,
        foulReason: null,
        winner: null,
        winReason: null,
        scoredOwnBall: true,
        message: `+${objectBallsPocketed.length} pt${objectBallsPocketed.length > 1 ? 's' : ''} para ${currentPlayer.name}. ¡Sigue tirando!`,
      };
    }

    return {
      nextTurn: nextPlayerIdx,
      ballInHand: false,
      foul: false,
      foulReason: null,
      winner: null,
      winReason: null,
      scoredOwnBall: false,
      message: `Turno de ${players[nextPlayerIdx].name}.`,
    };
  }

  // === Standard 1v1 (2P / vs IA) and 2v2 Teams (4P) ===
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

  const winLabel = (idx: PlayerIndex): string => {
    if (playerCount === 4) {
      const team = players[idx].team ?? ((idx % 2) as 0 | 1);
      return `Equipo ${team + 1}`;
    }
    return players[idx].name;
  };

  // Handle 8-ball pocketed
  if (eightPocketed) {
    if (isBreakShot) {
      if (foul) {
        return {
          nextTurn: nextPlayerIdx,
          ballInHand: false,
          foul: true,
          foulReason,
          winner: nextPlayerIdx,
          winReason: 'Falta al entronerar la bola 8 en el saque',
          scoredOwnBall: false,
          message: `¡${winLabel(nextPlayerIdx)} gana!`,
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
        message: `¡${winLabel(currentTurn)} gana!`,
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
        message: `¡${winLabel(currentTurn)} gana la partida!`,
      };
    }

    const reason = foul
      ? 'Falta al entronerar la bola 8'
      : 'Bola 8 entronerada antes de tiempo';
    return {
      nextTurn: nextPlayerIdx,
      ballInHand: false,
      foul: true,
      foulReason: reason,
      winner: nextPlayerIdx,
      winReason: reason,
      scoredOwnBall: false,
      message: `¡${winLabel(nextPlayerIdx)} gana! ${reason}.`,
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
      nextTurn: nextPlayerIdx,
      ballInHand: true,
      foul: true,
      foulReason,
      winner: null,
      winReason: null,
      assignedGroup,
      scoredOwnBall: false,
      message: `${foulReason}. Bola en mano para ${players[nextPlayerIdx].name}.`,
    };
  }

  if (scoredOwnBall) {
    const who = playerCount === 4 ? winLabel(currentTurn) : currentPlayer.name;
    const label =
      assignedGroup !== undefined
        ? assignedGroup.group === 'solid'
          ? `¡${who} juega con Lisas (1–7)!`
          : `¡${who} juega con Rayadas (9–15)!`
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
    nextTurn: nextPlayerIdx,
    ballInHand: false,
    foul: false,
    foulReason: null,
    winner: null,
    winReason: null,
    assignedGroup,
    scoredOwnBall: false,
    message: `Turno de ${players[nextPlayerIdx].name}.`,
  };
}
