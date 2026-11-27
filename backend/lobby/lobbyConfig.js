/**
 * Standard-Konfiguration für den Domino Lobby-Server.
 */
const DEFAULT_LOBBY_CONFIG = {
  gameId: 'domino_multiplayer',
  gameTitle: 'Domino Multiplayer',
  roomCodeLength: 4,
  minPlayers: 2,
  maxPlayers: 4,
  requireReady: true,
  emptyRoomTimeoutMs: 60000,
  maxPlayerNameLength: 12,
  defaultSettings: {
    targetScore: 100 // 0 = Einzelrunde, 50 / 100 / 150 = Match-Zielpunktzahl
  }
};

module.exports = DEFAULT_LOBBY_CONFIG;
