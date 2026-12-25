const opponentOf = (player) => player === 1 ? 2 : 1;

const isGroupBall = (number, group) => (
  group === 'lisas'
    ? number >= 1 && number <= 7
    : group === 'listradas' && number >= 9 && number <= 15
);

export function resolveShot({
  shooter,
  groups,
  pocketed,
  firstContact,
  scratched,
  railHit,
  breakRailBallCount,
  ownRemainingBefore,
  isBreak,
}) {
  const ownGroup = groups[shooter];
  const legalFirstContact = firstContact !== null && (
    isBreak
      ? firstContact >= 1 && firstContact <= 15
      : ownGroup === null
        ? firstContact !== 8 && firstContact >= 1 && firstContact <= 15
        : ownRemainingBefore === 0
          ? firstContact === 8
          : isGroupBall(firstContact, ownGroup)
  );
  const breakFoul = isBreak && pocketed.length === 0 && breakRailBallCount < 4;
  const noRailFoul = !isBreak && pocketed.length === 0 && !railHit;
  const foul = scratched || !legalFirstContact || breakFoul || noRailFoul;
  const eightPotted = pocketed.includes(8);
  const nextGroups = { ...groups };

  if (eightPotted && isBreak) {
    const nextPlayer = foul ? opponentOf(shooter) : shooter;
    return {
      foul,
      gameOver: false,
      groups: nextGroups,
      currentPlayer: nextPlayer,
      ballInHand: foul,
      winner: null,
      respotEight: true,
      retainTurn: !foul,
      message: foul
        ? `Falta na saída. Vez do jogador ${nextPlayer}. Branca na mão.`
        : `Bola 8 da saída reposicionada; mesa aberta. Jogador ${shooter} continua.`,
    };
  }

  if (eightPotted) {
    const won = !foul && ownGroup !== null && ownRemainingBefore === 0;
    const winner = won ? shooter : opponentOf(shooter);
    return {
      foul: !won,
      gameOver: true,
      groups: nextGroups,
      currentPlayer: winner,
      ballInHand: false,
      winner,
      respotEight: false,
      retainTurn: false,
      message: won
        ? `Jogador ${shooter} venceu! Bola 8 encaçapada legalmente.`
        : `Falta na bola 8. Jogador ${winner} venceu.`,
    };
  }

  const regularPocketed = pocketed.filter((number) => number !== 8);
  if (!foul && !isBreak && ownGroup === null) {
    const firstGroupBall = regularPocketed.find((number) => number >= 1 && number <= 15);
    if (firstGroupBall !== undefined) {
      nextGroups[shooter] = firstGroupBall <= 7 ? 'lisas' : 'listradas';
      nextGroups[opponentOf(shooter)] = firstGroupBall <= 7 ? 'listradas' : 'lisas';
    }
  }

  const assignedGroup = nextGroups[shooter];
  const ownBallPotted = assignedGroup === null
    ? regularPocketed.length > 0
    : regularPocketed.some((number) => isGroupBall(number, assignedGroup));
  const currentPlayer = foul
    ? opponentOf(shooter)
    : isBreak
      ? (regularPocketed.length > 0 ? shooter : opponentOf(shooter))
      : ownBallPotted
        ? shooter
        : opponentOf(shooter);

  return {
    foul,
    gameOver: false,
    groups: nextGroups,
    currentPlayer,
    ballInHand: foul,
    winner: null,
    respotEight: false,
    retainTurn: currentPlayer === shooter,
    message: foul
      ? `FALTA: vez do jogador ${currentPlayer}. Branca na mão.`
      : isBreak
        ? regularPocketed.length > 0
          ? `Saída válida. Mesa aberta; jogador ${currentPlayer} continua.`
          : `Saída sem encaçapar. Vez do jogador ${currentPlayer}.`
        : currentPlayer === shooter
          ? `Jogador ${shooter} continua. Grupo: ${assignedGroup || 'mesa aberta'}.`
          : `Vez do jogador ${currentPlayer}.`,
  };
}
