/**
 * DominoGame - Server-autoritative Engine für klassisches Zieh-Domino (Doppel-6, 28 Steine)
 * Unterstützt 2-4 Spieler, Einzelrunden und Matches bis Zielpunktzahl (50 / 100 / 150).
 */
class DominoGame {
  /**
   * @param {string} roomCode
   * @param {Array<{id: string, name: string, isHost: boolean}>} lobbyPlayers
   * @param {{ targetScore: number }} settings
   */
  constructor(roomCode, lobbyPlayers, settings = {}) {
    this.roomCode = roomCode;
    this.targetScore = Number(settings.targetScore ?? 100); // 0 = Einzelrunde
    this.roundNumber = 0;
    this.status = 'playing'; // 'playing' | 'round_over' | 'match_over'
    this.players = lobbyPlayers.map(p => ({
      id: p.id,
      name: p.name,
      isHost: !!p.isHost,
      disconnected: !!p.disconnected,
      hand: [],
      score: 0
    }));

    this.board = []; // [{ id, left, right, isDouble, playedBy, order }]
    this.anchorIndex = 0;
    this.boneyard = [];
    this.currentTurnIndex = 0;
    this.consecutivePasses = 0;
    this.hasDrawnThisTurn = false;
    this.moveCounter = 0;
    this.lastRoundResult = null;
    this.matchWinnerId = null;
    this.lastStarterWinnerId = null;
    this.lastAction = null;

    this.startNewRound();
  }

  /**
   * Erzeugt einen vollständigen, gemischten Doppel-6 Domino-Satz (28 Steine)
   */
  static createShuffledDeck() {
    const deck = [];
    for (let a = 0; a <= 6; a++) {
      for (let b = a; b <= 6; b++) {
        deck.push({ id: `${a}-${b}`, a, b });
      }
    }
    // Fisher-Yates Shuffle
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  /**
   * Berechnet die Augensumme einer Hand
   */
  static sumPips(hand) {
    return hand.reduce((sum, t) => sum + t.a + t.b, 0);
  }

  /**
   * Startet eine neue Runde (mischt, teilt aus, ermittelt Startspieler)
   */
  startNewRound() {
    this.roundNumber += 1;
    this.status = 'playing';
    this.board = [];
    this.anchorIndex = 0;
    this.consecutivePasses = 0;
    this.hasDrawnThisTurn = false;
    this.moveCounter = 0;
    this.lastRoundResult = null;

    const deck = DominoGame.createShuffledDeck();
    // 2 Spieler: 7 Steine (14 Talon), 3 Spieler: 7 Steine (7 Talon), 4 Spieler: 6 Steine (4 Talon)
    const tilesPerPlayer = this.players.length === 4 ? 6 : 7;

    this.players.forEach(p => {
      p.hand = deck.splice(0, tilesPerPlayer);
    });
    this.boneyard = deck;

    this.currentTurnIndex = this.determineStartingPlayerIndex();
    const starter = this.players[this.currentTurnIndex];

    this.lastAction = {
      type: 'round_start',
      playerId: starter.id,
      playerName: starter.name,
      message: `Runde ${this.roundNumber} gestartet! ${starter.name} beginnt.`
    };
  }

  /**
   * Startet ein komplettes neues Match (Punkte auf 0)
   */
  startRematch() {
    this.roundNumber = 0;
    this.matchWinnerId = null;
    this.lastStarterWinnerId = null;
    this.players.forEach(p => {
      p.score = 0;
    });
    this.startNewRound();
  }

  /**
   * Ermittelt den Startspieler:
   * - In Folgerunden: Gewinner der vorherigen Runde (falls vorhanden)
   * - In Runde 1 (oder nach Unentschieden): Spieler mit dem höchsten Pasch, sonst höchster Stein
   */
  determineStartingPlayerIndex() {
    if (this.lastStarterWinnerId) {
      const idx = this.players.findIndex(p => p.id === this.lastStarterWinnerId);
      if (idx !== -1) return idx;
    }

    // Höchster Pasch (6-6 bis 0-0)
    let bestPlayerIdx = -1;
    let bestDoubleVal = -1;
    this.players.forEach((p, idx) => {
      p.hand.forEach(t => {
        if (t.a === t.b && t.a > bestDoubleVal) {
          bestDoubleVal = t.a;
          bestPlayerIdx = idx;
        }
      });
    });

    if (bestPlayerIdx !== -1) return bestPlayerIdx;

    // Fallback: höchster Einzelstein (Augensumme, dann höherer Einzelwert)
    let bestScore = -1;
    let fallbackIdx = 0;
    this.players.forEach((p, idx) => {
      p.hand.forEach(t => {
        const val = (t.a + t.b) * 10 + Math.max(t.a, t.b);
        if (val > bestScore) {
          bestScore = val;
          fallbackIdx = idx;
        }
      });
    });
    return fallbackIdx;
  }

  getOpenEnds() {
    if (this.board.length === 0) {
      return { left: null, right: null };
    }
    return {
      left: this.board[0].left,
      right: this.board[this.board.length - 1].right
    };
  }

  /**
   * Prüft, an welchen Seiten ein Stein angelegt werden kann
   * @returns {Array<'left' | 'right'>}
   */
  getPlayableSides(tile) {
    if (this.board.length === 0) {
      return ['right'];
    }
    const ends = this.getOpenEnds();
    const sides = [];
    if (tile.a === ends.left || tile.b === ends.left) {
      sides.push('left');
    }
    if (tile.a === ends.right || tile.b === ends.right) {
      sides.push('right');
    }
    return sides;
  }

  hasAnyPlayableTile(player) {
    return player.hand.some(t => this.getPlayableSides(t).length > 0);
  }

  getCurrentPlayer() {
    return this.players[this.currentTurnIndex];
  }

  /**
   * Spieler legt einen Stein auf die gewählte Seite ('left' oder 'right')
   */
  playTile(socketId, tileId, side) {
    if (this.status !== 'playing') {
      return { success: false, message: 'Aktuell läuft keine aktive Runde.' };
    }

    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId) {
      return { success: false, message: 'Du bist nicht am Zug.' };
    }

    const tileIndex = player.hand.findIndex(t => t.id === tileId);
    if (tileIndex === -1) {
      return { success: false, message: 'Stein befindet sich nicht in deiner Hand.' };
    }

    const tile = player.hand[tileIndex];
    const validSides = this.getPlayableSides(tile);

    if (validSides.length === 0) {
      return { success: false, message: 'Dieser Stein passt an kein offenes Ende.' };
    }

    let chosenSide = side;
    if (this.board.length === 0) {
      chosenSide = 'right';
    } else if (!chosenSide || !validSides.includes(chosenSide)) {
      if (validSides.length === 1) {
        chosenSide = validSides[0];
      } else {
        return { success: false, message: 'Bitte wähle das linke oder rechte Ende.' };
      }
    }

    // Stein aus Hand entfernen
    player.hand.splice(tileIndex, 1);
    this.moveCounter += 1;

    if (this.board.length === 0) {
      this.board.push({
        id: tile.id,
        left: tile.a,
        right: tile.b,
        isDouble: tile.a === tile.b,
        playedBy: player.id,
        order: this.moveCounter
      });
      this.anchorIndex = 0;
    } else if (chosenSide === 'right') {
      const target = this.board[this.board.length - 1].right;
      const oriented = tile.a === target
        ? { left: tile.a, right: tile.b }
        : { left: tile.b, right: tile.a };
      this.board.push({
        id: tile.id,
        left: oriented.left,
        right: oriented.right,
        isDouble: tile.a === tile.b,
        playedBy: player.id,
        order: this.moveCounter
      });
    } else {
      const target = this.board[0].left;
      const oriented = tile.b === target
        ? { left: tile.a, right: tile.b }
        : { left: tile.b, right: tile.a };
      this.board.unshift({
        id: tile.id,
        left: oriented.left,
        right: oriented.right,
        isDouble: tile.a === tile.b,
        playedBy: player.id,
        order: this.moveCounter
      });
      this.anchorIndex += 1;
    }

    this.consecutivePasses = 0;
    this.lastAction = {
      type: 'play',
      playerId: player.id,
      playerName: player.name,
      tileId: tile.id,
      side: chosenSide,
      message: `${player.name} legt [${tile.a}|${tile.b}]`
    };

    // Prüfen, ob der Spieler alle Steine abgelegt hat (DOMINO!)
    if (player.hand.length === 0) {
      const result = this.finishRound('domino', player, tile.id);
      return { success: true, roundEnded: true, result };
    }

    // Nächster Spieler
    this.advanceTurn();
    return { success: true, roundEnded: false };
  }

  /**
   * Spieler zieht maximal 1 Stein vom Talon (nur wenn kein Stein auf der Hand passt)
   */
  drawTile(socketId) {
    if (this.status !== 'playing') {
      return { success: false, message: 'Aktuell läuft keine aktive Runde.' };
    }

    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId) {
      return { success: false, message: 'Du bist nicht am Zug.' };
    }

    if (this.hasAnyPlayableTile(player)) {
      return { success: false, message: 'Du hast bereits einen passenden Stein auf der Hand.' };
    }

    if (this.hasDrawnThisTurn) {
      return { success: false, message: 'Du hast bereits 1 Stein gezogen. Klicke auf Weiter.' };
    }

    if (this.boneyard.length === 0) {
      return { success: false, message: 'Der Talon ist leer. Klicke auf Weiter.' };
    }

    const drawnTile = this.boneyard.pop();
    player.hand.push(drawnTile);
    this.hasDrawnThisTurn = true;

    const canPlayDrawn = this.getPlayableSides(drawnTile).length > 0;
    this.lastAction = {
      type: 'draw',
      playerId: player.id,
      playerName: player.name,
      message: canPlayDrawn
        ? `${player.name} zieht 1 Stein vom Talon und kann legen.`
        : `${player.name} zieht 1 Stein vom Talon (passt nicht).`
    };

    return { success: true, drawnTile, canPlayDrawn };
  }

  /**
   * Spieler gibt ab ("Weiter") – erlaubt wenn kein Stein passt und entweder bereits 1 Stein gezogen wurde oder der Talon leer ist
   */
  passTurn(socketId) {
    if (this.status !== 'playing') {
      return { success: false, message: 'Aktuell läuft keine aktive Runde.' };
    }

    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId) {
      return { success: false, message: 'Du bist nicht am Zug.' };
    }

    if (this.hasAnyPlayableTile(player)) {
      return { success: false, message: 'Du kannst noch einen Stein legen.' };
    }

    if (this.boneyard.length > 0 && !this.hasDrawnThisTurn) {
      return { success: false, message: 'Bitte zuerst 1 Stein vom Talon ziehen.' };
    }

    // Blockade-Zähler nur erhöhen, wenn der Talon bereits leer war (ohne Ziehen in diesem Zug)
    if (this.boneyard.length === 0 && !this.hasDrawnThisTurn) {
      this.consecutivePasses += 1;
    } else {
      this.consecutivePasses = 0;
    }

    this.lastAction = {
      type: 'pass',
      playerId: player.id,
      playerName: player.name,
      message: `${player.name} gibt weiter.`
    };

    // Wenn alle Spieler hintereinander bei leerem Talon weitergegeben haben -> Blockade!
    if (this.consecutivePasses >= this.players.length) {
      const result = this.finishRound('blocked', null);
      return { success: true, roundEnded: true, result };
    }

    this.advanceTurn();
    return { success: true, roundEnded: false };
  }

  advanceTurn() {
    this.hasDrawnThisTurn = false;
    this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
  }

  /**
   * Wertet das Rundenende aus (Domino oder Blockade) und prüft auf Match-Sieg
   */
  finishRound(reason, dominoWinner, winningTileId = null) {
    const pipBreakdown = this.players.map(p => ({
      id: p.id,
      name: p.name,
      pips: DominoGame.sumPips(p.hand),
      hand: [...p.hand]
    }));

    let winner = dominoWinner;
    let isTie = false;

    if (reason === 'blocked') {
      const minPips = Math.min(...pipBreakdown.map(b => b.pips));
      const lowest = pipBreakdown.filter(b => b.pips === minPips);
      if (lowest.length === 1) {
        winner = this.players.find(p => p.id === lowest[0].id);
      } else {
        isTie = true;
      }
    }

    let pointsAwarded = 0;
    if (winner && !isTie) {
      pointsAwarded = pipBreakdown
        .filter(b => b.id !== winner.id)
        .reduce((sum, b) => sum + b.pips, 0);
      winner.score += pointsAwarded;
      this.lastStarterWinnerId = winner.id;
    } else {
      this.lastStarterWinnerId = null;
    }

    const isMatchOver =
      this.targetScore === 0 ||
      (winner && !isTie && winner.score >= this.targetScore);

    this.status = isMatchOver ? 'match_over' : 'round_over';
    this.matchWinnerId = isMatchOver && winner && !isTie ? winner.id : null;

    this.lastRoundResult = {
      roundNumber: this.roundNumber,
      reason, // 'domino' | 'blocked'
      winningTileId: reason === 'domino' ? winningTileId : null,
      isTie,
      winnerId: winner && !isTie ? winner.id : null,
      winnerName: winner && !isTie ? winner.name : null,
      pointsAwarded,
      targetScore: this.targetScore,
      isMatchOver,
      breakdown: pipBreakdown.map(b => {
        const pl = this.players.find(p => p.id === b.id);
        return {
          ...b,
          totalScore: pl ? pl.score : 0
        };
      })
    };

    if (isTie) {
      this.lastAction = {
        type: 'round_over',
        message: 'Blockade! Unentschieden – niemand erhält Punkte.'
      };
    } else if (reason === 'domino') {
      this.lastAction = {
        type: 'round_over',
        message: `Domino! ${winner.name} gewinnt Runde ${this.roundNumber} (+${pointsAwarded} Pkt.).`
      };
    } else {
      this.lastAction = {
        type: 'round_over',
        message: `Blockade! ${winner.name} gewinnt mit den wenigsten Augen (+${pointsAwarded} Pkt.).`
      };
    }

    return this.lastRoundResult;
  }

  /**
   * Aktualisiert Socket-ID eines Spielers bei Reconnect
   */
  handleReconnect(oldSocketId, newSocketId) {
    const player = this.players.find(p => p.id === oldSocketId);
    if (!player) return false;
    player.id = newSocketId;
    player.disconnected = false;
    if (this.lastStarterWinnerId === oldSocketId) this.lastStarterWinnerId = newSocketId;
    if (this.matchWinnerId === oldSocketId) this.matchWinnerId = newSocketId;
    return true;
  }

  /**
   * Markiert Spieler bei Verbindungsabbruch
   */
  handleDisconnect(socketId) {
    const player = this.players.find(p => p.id === socketId);
    if (player) {
      player.disconnected = true;
    }
  }

  /**
   * Synchronisiert Host-Status aus LobbyRoom
   */
  syncHosts(lobbyPlayers) {
    const hostSet = new Set(lobbyPlayers.filter(p => p.isHost).map(p => p.id));
    this.players.forEach(p => {
      p.isHost = hostSet.has(p.id);
    });
  }

  /**
   * Erzeugt den personalisierten Spielzustand für einen einzelnen Spieler
   */
  getStateForPlayer(socketId) {
    const me = this.players.find(p => p.id === socketId);
    const currentPlayer = this.getCurrentPlayer();
    const isMyTurn = this.status === 'playing' && currentPlayer && currentPlayer.id === socketId;
    const ends = this.getOpenEnds();

    const myHand = me
      ? me.hand.map(tile => ({
          ...tile,
          playableSides: isMyTurn ? this.getPlayableSides(tile) : []
        }))
      : [];

    const canPlayAny = isMyTurn && myHand.some(t => t.playableSides.length > 0);
    const canDraw = isMyTurn && !canPlayAny && !this.hasDrawnThisTurn && this.boneyard.length > 0;
    const canPass = isMyTurn && !canPlayAny && (this.hasDrawnThisTurn || this.boneyard.length === 0);

    return {
      roomCode: this.roomCode,
      status: this.status,
      roundNumber: this.roundNumber,
      targetScore: this.targetScore,
      board: this.board,
      anchorIndex: this.anchorIndex,
      openEnds: ends,
      boneyardCount: this.boneyard.length,
      currentTurnPlayerId: currentPlayer ? currentPlayer.id : null,
      currentTurnPlayerName: currentPlayer ? currentPlayer.name : null,
      isMyTurn,
      canDraw,
      canPass,
      myId: socketId,
      isHost: me ? me.isHost : false,
      myHand,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        disconnected: p.disconnected,
        tileCount: p.hand.length,
        score: p.score,
        isCurrentTurn: this.status === 'playing' && currentPlayer && currentPlayer.id === p.id
      })),
      lastAction: this.lastAction,
      lastRoundResult: this.lastRoundResult
    };
  }
}

module.exports = DominoGame;
