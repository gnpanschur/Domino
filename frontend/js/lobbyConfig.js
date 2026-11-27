/**
 * Clientseitige Konfiguration für das Domino Multiplayer-Spiel.
 */
const GAME_LOBBY_CONFIG = {
  gameTitle: 'DOMINO',
  logoLetters: [
    { text: 'D', color: 'red' },
    { text: 'O', color: 'yellow' },
    { text: 'M', color: 'green' },
    { text: 'I', color: 'blue' },
    { text: 'N', color: 'yellow' },
    { text: 'O', color: 'red' }
  ],
  subtitle: 'Klassisches Zieh-Domino · 2–4 Spieler',

  minPlayers: 2,
  maxPlayers: 4,

  storageKeyName: 'domino_player_name',

  enableWhatsAppShare: true,
  enableCopyCode: true,
  enableReadySystem: true,

  onGameStart: function(roomState) {
    console.log('[Domino] Spiel gestartet:', roomState);
    if (window.dominoApp) {
      window.dominoApp.onGameStarted(roomState);
    }
  }
};

if (typeof window !== 'undefined') {
  window.GAME_LOBBY_CONFIG = GAME_LOBBY_CONFIG;
}
