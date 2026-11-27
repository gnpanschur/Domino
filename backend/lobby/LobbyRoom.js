const DEFAULT_LOBBY_CONFIG = require('./lobbyConfig');

const ALLOWED_TARGET_SCORES = [0, 50, 100, 150];

class LobbyRoom {
  /**
   * @param {string} code - 4-stelliger Raumcode
   * @param {Object} [customConfig] - Optionale Raumkonfiguration
   */
  constructor(code, customConfig = {}) {
    this.code = code;
    this.config = { ...DEFAULT_LOBBY_CONFIG, ...customConfig };
    this.players = [];
    this.status = 'lobby'; // 'lobby' | 'playing' | 'ended'
    this.createdAt = Date.now();
    this.deletionTimeout = null;
    this.onGameStartCallback = null;
    this.settings = {
      ...(DEFAULT_LOBBY_CONFIG.defaultSettings || { targetScore: 100 }),
      ...(customConfig.defaultSettings || {})
    };
    this.customData = {};
  }

  /**
   * Registriert den Handler, der aufgerufen wird, wenn das Spiel gestartet wird
   * @param {Function} callback
   */
  setGameStartHandler(callback) {
    this.onGameStartCallback = callback;
  }

  /**
   * Aktualisiert die Spieleinstellungen (nur Host in der Lobby)
   * @param {string} socketId
   * @param {Object} newSettings
   * @returns {{ success: boolean, message?: string }}
   */
  updateSettings(socketId, newSettings = {}) {
    const player = this.players.find(p => p.id === socketId);
    if (!player || !player.isHost) {
      return { success: false, message: 'Nur der Host kann Einstellungen ändern' };
    }
    if (this.status !== 'lobby') {
      return { success: false, message: 'Einstellungen können nur in der Lobby geändert werden' };
    }

    if (newSettings.targetScore !== undefined) {
      const parsed = Number(newSettings.targetScore);
      if (!ALLOWED_TARGET_SCORES.includes(parsed)) {
        return { success: false, message: 'Ungültige Zielpunktzahl' };
      }
      this.settings.targetScore = parsed;
    }

    return { success: true };
  }

  /**
   * Fügt einen Spieler zur Lobby hinzu oder verbindet ihn bei Reconnect neu
   * @param {string} socketId
   * @param {string} playerName
   * @returns {{ success: boolean, reconnected?: boolean, oldSocketId?: string, message?: string }}
   */
  addPlayer(socketId, playerName) {
    const cleanName = (playerName || 'Spieler').trim().substring(0, this.config.maxPlayerNameLength);
    if (!cleanName) {
      return { success: false, message: 'Ungültiger Spielername' };
    }

    // Prüfen, ob Socket bereits im Raum ist
    const existingById = this.players.find(p => p.id === socketId);
    if (existingById) {
      existingById.name = cleanName;
      existingById.disconnected = false;
      return { success: true };
    }

    // Reconnect während laufendem Spiel über Spielernamen erlauben
    if (this.status !== 'lobby') {
      const disconnectedMatch = this.players.find(
        p => p.disconnected && p.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (disconnectedMatch) {
        const oldSocketId = disconnectedMatch.id;
        disconnectedMatch.id = socketId;
        disconnectedMatch.disconnected = false;
        return { success: true, reconnected: true, oldSocketId };
      }
      return { success: false, message: 'Spiel wurde bereits gestartet' };
    }

    // Raum voll?
    if (this.players.length >= this.config.maxPlayers) {
      return { success: false, message: `Raum ist voll (max. ${this.config.maxPlayers} Spieler)` };
    }

    // Doppelten Namen in der Lobby verhindern (falls gewünscht, sanft nummerieren)
    let uniqueName = cleanName;
    let suffix = 2;
    while (this.players.some(p => p.name.toLowerCase() === uniqueName.toLowerCase())) {
      const base = cleanName.substring(0, Math.max(1, this.config.maxPlayerNameLength - String(suffix).length));
      uniqueName = `${base}${suffix}`;
      suffix++;
    }

    const isHost = this.players.length === 0;
    const newPlayer = {
      id: socketId,
      name: uniqueName,
      isHost: isHost,
      isReady: true,
      disconnected: false,
      joinedAt: Date.now()
    };

    this.players.push(newPlayer);
    return { success: true };
  }

  /**
   * Markiert einen Spieler im Spiel als getrennt oder entfernt ihn in der Lobby
   * @param {string} socketId
   * @param {boolean} [forceRemove=false]
   * @returns {boolean} Ob der Raum nun keine aktiven Spieler mehr hat
   */
  removePlayer(socketId, forceRemove = false) {
    const index = this.players.findIndex(p => p.id === socketId);
    if (index === -1) {
      return this.players.every(p => p.disconnected);
    }

    // Während eines laufenden Spiels bei unabsichtlichem Disconnect erst als getrennt markieren
    if (this.status === 'playing' && !forceRemove) {
      this.players[index].disconnected = true;
      return this.players.every(p => p.disconnected);
    }

    const removedPlayer = this.players.splice(index, 1)[0];

    // Falls der Host gegangen ist, nächsten aktiven Spieler zum Host befördern
    if (removedPlayer && removedPlayer.isHost && this.players.length > 0) {
      const nextHost = this.players.find(p => !p.disconnected) || this.players[0];
      nextHost.isHost = true;
      nextHost.isReady = true;
    }

    return this.players.length === 0 || this.players.every(p => p.disconnected);
  }

  /**
   * Toggelt den Ready-Status eines Spielers
   * @param {string} socketId
   * @returns {boolean}
   */
  toggleReady(socketId) {
    const player = this.players.find(p => p.id === socketId);
    if (player && !player.isHost) {
      player.isReady = !player.isReady;
      return player.isReady;
    }
    return false;
  }

  /**
   * Prüft, ob das Spiel gestartet werden kann
   * @returns {{ canStart: boolean, reason?: string }}
   */
  canStartGame() {
    if (this.players.length < this.config.minPlayers) {
      return {
        canStart: false,
        reason: `Mindestens ${this.config.minPlayers} Spieler erforderlich (aktuell: ${this.players.length})`
      };
    }

    if (this.config.requireReady) {
      const allReady = this.players.every(p => p.isReady || p.isHost);
      if (!allReady) {
        return {
          canStart: false,
          reason: 'Nicht alle Spieler sind bereit'
        };
      }
    }

    return { canStart: true };
  }

  /**
   * Startet das Spiel im Raum (nur durch Host erlaubt)
   * @param {string} socketId
   * @returns {{ success: boolean, message?: string }}
   */
  startGame(socketId) {
    const player = this.players.find(p => p.id === socketId);
    if (!player || !player.isHost) {
      return { success: false, message: 'Nur der Host kann das Spiel starten' };
    }

    const check = this.canStartGame();
    if (!check.canStart) {
      return { success: false, message: check.reason };
    }

    this.status = 'playing';

    if (typeof this.onGameStartCallback === 'function') {
      this.onGameStartCallback(this);
    }

    return { success: true };
  }

  /**
   * Setzt den Status des Raums zurück zur Lobby und entfernt dauerhaft getrennte Spieler
   */
  resetToLobby() {
    this.status = 'lobby';
    this.players = this.players.filter(p => !p.disconnected);
    if (this.players.length > 0 && !this.players.some(p => p.isHost)) {
      this.players[0].isHost = true;
    }
    this.players.forEach(p => {
      p.isReady = true;
    });
  }

  /**
   * Gibt den bereinigten Client-Zustand des Raums zurück
   */
  getClientState() {
    const hostPlayer = this.players.find(p => p.isHost);
    const startCheck = this.canStartGame();

    return {
      code: this.code,
      status: this.status,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        isReady: p.isReady,
        disconnected: !!p.disconnected
      })),
      hostId: hostPlayer ? hostPlayer.id : null,
      minPlayers: this.config.minPlayers,
      maxPlayers: this.config.maxPlayers,
      canStart: startCheck.canStart,
      startReason: startCheck.reason || null,
      settings: { ...this.settings },
      config: {
        gameId: this.config.gameId,
        gameTitle: this.config.gameTitle,
        minPlayers: this.config.minPlayers,
        maxPlayers: this.config.maxPlayers
      }
    };
  }
}

module.exports = LobbyRoom;
